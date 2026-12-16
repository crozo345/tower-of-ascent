import type {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
const sqlite:typeof import('node:sqlite')=createRequire(import.meta.url)('node:sqlite');
import {randomUUID, randomBytes,createHash} from 'node:crypto';
import {buyableItems,prices,type BuyableItem,type Item,type Account} from '../src/social/protocol';

const hash=(token:string)=>createHash('sha256').update(token).digest('hex');

/** Strict English online name: starts with A-Z, 3..16 chars of A-Z, 0-9, _, - */
export const ENGLISH_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{2,15}$/;

export function isValidEnglishName(raw: string): boolean {
  return ENGLISH_NAME_RE.test(raw.trim());
}

export class Economy {
  db:DatabaseSync;
  constructor(path:string){
    this.db=new sqlite.DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, identity TEXT UNIQUE NOT NULL,
        coins INTEGER NOT NULL DEFAULT 0 CHECK(coins>=0), lap INTEGER NOT NULL DEFAULT 1, name TEXT);
      CREATE TABLE IF NOT EXISTS inventory(player TEXT REFERENCES players(id), item TEXT, PRIMARY KEY(player,item));
      CREATE TABLE IF NOT EXISTS ledger(player TEXT REFERENCES players(id), ref TEXT, delta INTEGER NOT NULL,
        created INTEGER DEFAULT(unixepoch()), PRIMARY KEY(player,ref));`);
    try {
      this.db.exec('ALTER TABLE players ADD COLUMN name TEXT');
    } catch {
      // Column already exists on migrated databases
    }
    this.db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_players_name_nocase ON players(LOWER(name)) WHERE name IS NOT NULL'
    );
  }
  identify(token?:string){
    if(token){
      const row=this.db.prepare('SELECT id FROM players WHERE identity=?').get(hash(token));
      return row ? {id:String(row.id),token} : null;
    }
    const id=randomUUID(), key=randomBytes(32).toString('hex');
    this.db.prepare('INSERT INTO players(id,identity) VALUES(?,?)').run(id,hash(key));
    return {id,token:key};
  }
  private generateUniquePlayerName(activeNames?: Set<string>): string {
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = `Player${Math.floor(10000 + Math.random() * 90000)}`;
      const lower = candidate.toLowerCase();
      if (activeNames?.has(lower)) continue;
      const existing = this.db.prepare('SELECT 1 FROM players WHERE LOWER(name)=LOWER(?)').get(candidate);
      if (!existing) return candidate;
    }
    return `Player${Math.floor(100000 + Math.random() * 899999)}`;
  }
  ensureName(id: string, preferred?: string, activeNames?: Set<string>): string {
    const row = this.db.prepare('SELECT name FROM players WHERE id=?').get(id);
    const saved = typeof row?.name === 'string' ? row.name.trim() : '';
    if (saved && isValidEnglishName(saved) && !activeNames?.has(saved.toLowerCase())) {
      return saved;
    }
    const cleanPref = typeof preferred === 'string' ? preferred.trim() : '';
    if (cleanPref && isValidEnglishName(cleanPref) && !activeNames?.has(cleanPref.toLowerCase())) {
      const taken = this.db
        .prepare('SELECT id FROM players WHERE LOWER(name)=LOWER(?) AND id!=?')
        .get(cleanPref, id);
      if (!taken) {
        try {
          this.db.prepare('UPDATE players SET name=? WHERE id=?').run(cleanPref, id);
          return cleanPref;
        } catch {
          // Race fallback to unique random PlayerXXXXX
        }
      }
    }
    const generated = this.generateUniquePlayerName(activeNames);
    this.db.prepare('UPDATE players SET name=? WHERE id=?').run(generated, id);
    return generated;
  }
  rename(
    id: string,
    raw: string,
    activeNames?: Set<string>
  ): { ok: true; name: string } | { ok: false; reason: 'invalid' | 'taken' } {
    const clean = raw.trim();
    if (!isValidEnglishName(clean)) {
      return { ok: false, reason: 'invalid' };
    }
    if (activeNames?.has(clean.toLowerCase())) {
      return { ok: false, reason: 'taken' };
    }
    const taken = this.db
      .prepare('SELECT id FROM players WHERE LOWER(name)=LOWER(?) AND id!=?')
      .get(clean, id);
    if (taken) {
      return { ok: false, reason: 'taken' };
    }
    try {
      this.db.prepare('UPDATE players SET name=? WHERE id=?').run(clean, id);
      return { ok: true, name: clean };
    } catch {
      return { ok: false, reason: 'taken' };
    }
  }
  account(id:string):Account{
    const row=this.db.prepare('SELECT coins,lap,name FROM players WHERE id=?').get(id)!;
    const prefix=`lap:${row.lap}:`;
    return {
      coins:Number(row.coins),
      owned:this.db.prepare('SELECT item FROM inventory WHERE player=?').all(id).map(r=>r.item as Item),
      picked:this.db.prepare('SELECT ref FROM ledger WHERE player=? AND ref LIKE ?').all(id,prefix+'%').map(r=>String(r.ref).slice(prefix.length)),
      name:typeof row.name==='string'?row.name:undefined,
    };
  }
  grantPlaytest(id:string){
    return this.atomic(()=>{
      if(!this.db.prepare("INSERT OR IGNORE INTO ledger(player,ref,delta) VALUES(?,'playtest:v1',500)").run(id).changes)return false;
      return !!this.db.prepare('UPDATE players SET coins=coins+500 WHERE id=?').run(id).changes;
    });
  }
  grantDevCoins(id:string,amount=500){
    const safe=Math.max(1,Math.min(2000,Math.floor(amount)));
    return this.atomic(()=>{
      const ref='dev:bonus:'+randomUUID();
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,ref,safe);
      return !!this.db.prepare('UPDATE players SET coins=coins+? WHERE id=?').run(safe,id).changes;
    });
  }
  grantAdReward(id:string,amount=50){
    const safe=Math.max(10,Math.min(100,Math.floor(amount)));
    return this.atomic(()=>{
      const ref='ad:reward:'+randomUUID();
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,ref,safe);
      return !!this.db.prepare('UPDATE players SET coins=coins+? WHERE id=?').run(safe,id).changes;
    });
  }
  finish(id:string){this.db.prepare('UPDATE players SET lap=lap+1 WHERE id=?').run(id);}
  private atomic(op:()=>boolean){
    this.db.exec('BEGIN IMMEDIATE');
    try{const ok=op();this.db.exec(ok?'COMMIT':'ROLLBACK');return ok;}
    catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  collect(id:string,coin:string){
    return this.atomic(()=>{
      const log=this.db.prepare(`INSERT OR IGNORE INTO ledger(player,ref,delta) SELECT id,'lap:'||lap||':'||?,1 FROM players WHERE id=?`).run(coin,id);
      if(!log.changes)return false;
      return !!this.db.prepare('UPDATE players SET coins=coins+1 WHERE id=?').run(id).changes;
    });
  }
  buy(id:string,item:BuyableItem){
    if(!buyableItems.includes(item))return false;
    const cost=prices[item];
    return this.atomic(()=>{
      if(!this.db.prepare('INSERT OR IGNORE INTO inventory VALUES(?,?)').run(id,item).changes)return false;
      if(!this.db.prepare('UPDATE players SET coins=coins-? WHERE id=? AND coins>=?').run(cost,id,cost).changes)return false;
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,'buy:'+item,-cost);
      return true;
    });
  }
  unlockFree(id:string,item:Item){
    return this.atomic(()=>{
      if(!this.db.prepare('INSERT OR IGNORE INTO inventory VALUES(?,?)').run(id,item).changes)return false;
      this.db.prepare('INSERT OR IGNORE INTO ledger(player,ref,delta) VALUES(?,?,0)').run(id,'free:'+item);
      return true;
    });
  }
}
