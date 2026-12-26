import { Injectable, signal } from '@angular/core';
import initSqlJs, { Database } from 'sql.js';
import { VaultRecord, randomSalt, derive, seal, openVault, isVault } from './vault';

export interface Book { id:number; title:string; author:string; genre:string; status:string; rating:number; pages:number; page:number; cover:string; notes:string; favorite:number; created_at:string; }
export interface JournalEntry { id:number; book_id:number; body:string; kind:string; created_at:string; title?:string; }
@Injectable({providedIn:'root'})
export class LibraryService {
  books=signal<Book[]>([]); entries=signal<JournalEntry[]>([]); ready=signal(false);
  private db!:Database;
  private key:CryptoKey|null=null; private salt=''; private pending=Promise.resolve();
  hasAccount=signal(false); initialized=signal(false);
  async init():Promise<void>{ 
    if(!crypto.subtle)throw new Error('Apri FOLIO tramite HTTPS.');
    const saved=await this.getSaved();this.hasAccount.set(isVault(saved));this.initialized.set(true);
  }
  async unlock(password:string):Promise<void>{
    const saved=await this.getSaved(), existing=isVault(saved);
    if(!existing&&password.length<12)throw new Error('Scegli una password di almeno 12 caratteri.');
    const salt=existing?saved.salt:randomSalt();
    const key=await derive(password,salt);
    let raw:Uint8Array|undefined;
    if(existing){try{raw=await openVault(saved,key);}catch{throw new Error('Password errata o archivio danneggiato.');}}
    else if(saved instanceof ArrayBuffer)raw=new Uint8Array(saved);
    else if(saved!==null)throw new Error('Archivio non riconosciuto.');
    const SQL=await initSqlJs({locateFile:file=>new URL(file,document.baseURI).href});
    const next=raw?new SQL.Database(raw):new SQL.Database();
    try{
      next.run(`CREATE TABLE IF NOT EXISTS books (id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,author TEXT NOT NULL,genre TEXT DEFAULT '',status TEXT DEFAULT 'Da leggere',rating INTEGER DEFAULT 0,pages INTEGER DEFAULT 0,page INTEGER DEFAULT 0,cover TEXT DEFAULT '',notes TEXT DEFAULT '',favorite INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT,book_id INTEGER NOT NULL,body TEXT NOT NULL,kind TEXT DEFAULT 'Nota',created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(book_id) REFERENCES books(id));`);
      if(!existing)await this.writeSaved(await seal(next.export(),key,salt));
      this.db=next;this.key=key;this.salt=salt;this.refresh();this.hasAccount.set(true);this.ready.set(true);
    }catch(error){next.close();this.key=null;throw error;}
  }
  async lock(){this.ready.set(false);try{await this.pending;}finally{this.key=null;this.salt='';this.db.close();this.books.set([]);this.entries.set([]);}}
  private connect():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open('folio-db',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);});}
  private async getSaved():Promise<unknown>{const db=await this.connect();try{return await new Promise((resolve,reject)=>{const r=db.transaction('files','readonly').objectStore('files').get('library');r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(r.error);});}finally{db.close();}}
  private async writeSaved(record:VaultRecord){const db=await this.connect();try{await new Promise<void>((resolve,reject)=>{const t=db.transaction('files','readwrite');t.objectStore('files').put(record,'library');t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error);});}finally{db.close();}}
  private async persist(){const key=this.key;if(!key)throw new Error('Archivio bloccato.');const salt=this.salt,raw=this.db.export();const task=this.pending.catch(()=>{}).then(async()=>this.writeSaved(await seal(raw,key,salt)));this.pending=task;await task;}
  private query<T>(sql:string,params:any[]=[]):T[]{const st=this.db.prepare(sql);st.bind(params);const out:T[]=[];while(st.step())out.push(st.getAsObject() as T);st.free();return out;}
  private refresh(){this.books.set(this.query<Book>('SELECT * FROM books ORDER BY favorite DESC, id DESC'));this.entries.set(this.query<JournalEntry>('SELECT e.*,b.title FROM entries e JOIN books b ON b.id=e.book_id ORDER BY e.id DESC'));}
  async addBook(b:Partial<Book>){this.db.run('INSERT INTO books(title,author,genre,status,rating,pages,page,cover,notes,favorite) VALUES(?,?,?,?,?,?,?,?,?,?)',[b.title||'',b.author||'',b.genre||'',b.status||'Da leggere',b.rating||0,b.pages||0,b.page||0,b.cover||'',b.notes||'',b.favorite||0]);await this.save();}
  async updateBook(id:number,fields:Partial<Book>){const allowed=['title','author','genre','status','rating','pages','page','cover','notes','favorite'];const keys=Object.keys(fields).filter(k=>allowed.includes(k));if(!keys.length)return;this.db.run(`UPDATE books SET ${keys.map(k=>k+'=?').join(',')} WHERE id=?`,[...keys.map(k=>(fields as any)[k]),id]);await this.save();}
  async deleteBook(id:number){this.db.run('DELETE FROM entries WHERE book_id=?',[id]);this.db.run('DELETE FROM books WHERE id=?',[id]);await this.save();}
  async addEntry(bookId:number,body:string,kind:string){this.db.run('INSERT INTO entries(book_id,body,kind) VALUES(?,?,?)',[bookId,body,kind]);await this.save();}
  async deleteEntry(id:number){this.db.run('DELETE FROM entries WHERE id=?',[id]);await this.save();}
  private async save(){await this.persist();this.refresh();}
  async exportDb(){
    if(!this.key)return;
    const record=await seal(this.db.export(),this.key,this.salt);
    this.download(new Blob([JSON.stringify(record)],{type:'application/json'}),'folio-backup.folio');
  }
  exportPlainDb(){
    if(!confirm('Il file SQLite non sarà cifrato. Esportarlo comunque?'))return;
    this.download(new Blob([new Uint8Array(this.db.export())],{type:'application/vnd.sqlite3'}),'folio-backup.sqlite');
  }
  private download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  async importDb(file:File,password?:string){
    let raw=new Uint8Array(await file.arrayBuffer());
    if(file.name.toLowerCase().endsWith('.folio')){
      const value:unknown=JSON.parse(new TextDecoder().decode(raw));
      if(!isVault(value)||!password)throw new Error('Backup cifrato non valido.');
      try{raw=await openVault(value,await derive(password,value.salt));}catch{throw new Error('Password del backup errata o file danneggiato.');}
    }
    if(String.fromCharCode(...raw.slice(0,15))!=='SQLite format 3')throw new Error('Il file non è un database SQLite valido');
    const SQL=await initSqlJs({locateFile:f=>new URL(f,document.baseURI).href});
    const next=new SQL.Database(raw);
    try{next.exec('SELECT id,title,author,genre,status,rating,pages,page,cover,notes,favorite,created_at FROM books LIMIT 0');next.exec('SELECT id,book_id,body,kind,created_at FROM entries LIMIT 0');}
    catch{next.close();throw new Error('Backup Folio non valido');}
    const previous=this.db;this.db=next;try{await this.save();previous.close();}catch(e){this.db=previous;next.close();throw e;}
  }
}
