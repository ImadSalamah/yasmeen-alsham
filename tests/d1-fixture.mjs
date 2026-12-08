// Test adapter for the subset of the Cloudflare D1 API used by the worker.
// SQL and transactions run on a fresh, real in-memory SQLite database.
import {DatabaseSync} from 'node:sqlite';

class BoundStatement {
  constructor(db,sql,params=[]) {
    this.db=db;
    this.sql=sql;
    this.params=params;
  }
  bind(...params) { return new BoundStatement(this.db,this.sql,params); }
  async first(column) {
    const row=this.db.prepare(this.sql).get(...this.params);
    if(row===undefined) return null;
    return column===undefined ? {...row} : row[column];
  }
  async all() {
    const results=this.db.prepare(this.sql).all(...this.params).map(row=>({...row}));
    return {success:true,results,meta:{changes:0}};
  }
  async run() {
    const info=this.db.prepare(this.sql).run(...this.params);
    return {success:true,results:[],meta:{changes:Number(info.changes),last_row_id:Number(info.lastInsertRowid)}};
  }
}
export class LocalD1 {
  constructor() {
    this.sqlite=new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys=ON;');
  }
  prepare(sql) { return new BoundStatement(this.sqlite,sql); }
  async exec(sql) { this.sqlite.exec(sql); return {count:1,duration:0}; }
  async batch(statements) {
    this.sqlite.exec('BEGIN');
    try {
      const results=[];
      for(const statement of statements) {
        const info=this.sqlite.prepare(statement.sql);
        if(info.columns().length) results.push(await statement.all());
        else results.push(await statement.run());
      }
      this.sqlite.exec('COMMIT');
      return results;
    } catch(error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  close() { this.sqlite.close(); }
}
