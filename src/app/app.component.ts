import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Book, LibraryService } from './library.service';
@Component({selector:'app-root',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./app.component.html'})
export class AppComponent implements OnInit {
  lib=inject(LibraryService); view=signal<'dashboard'|'library'|'journal'>('dashboard'); search=signal(''); filter=signal('Tutti'); dialog=signal(false); selected=signal<Book|null>(null); notice=signal('');
  draft:Partial<Book>={}; entryText=''; entryKind='Nota';
  password=''; repeatPassword=''; loginBusy=false; backupFile:File|null=null; backupPassword='';
  filtered=computed(()=>this.lib.books().filter(b=>(this.filter()==='Tutti'||b.status===this.filter())&&`${b.title} ${b.author} ${b.genre}`.toLowerCase().includes(this.search().toLowerCase())));
  reading=computed(()=>this.lib.books().filter(b=>b.status==='In lettura'));
  finished=computed(()=>this.lib.books().filter(b=>b.status==='Letto'));
  completionRate=computed(()=>this.lib.books().length?Math.round(this.finished().length/this.lib.books().length*100):0);
  pages=computed(()=>this.finished().reduce((s,b)=>s+b.pages,0));
  async ngOnInit(){try{await this.lib.init();}catch(e){this.notice.set('Impossibile inizializzare SQLite.');console.error(e);}}
  async signIn(){if(this.loginBusy)return;this.notice.set('');if(!this.lib.hasAccount()&&this.password!==this.repeatPassword){this.notice.set('Le password non coincidono.');return;}this.loginBusy=true;
    try{await this.lib.unlock(this.password);}catch(e){this.notice.set(e instanceof Error?e.message:'Accesso non riuscito.');}
    finally{this.password='';this.repeatPassword='';this.loginBusy=false;}
  }
  async logout(){this.selected.set(null);this.dialog.set(false);this.draft={};this.entryText='';this.search.set('');this.filter.set('Tutti');this.view.set('dashboard');this.backupFile=null;this.backupPassword='';this.notice.set('');try{await this.lib.lock();}catch{this.notice.set('Errore di salvataggio prima del blocco.');}}
  navigate(v:'dashboard'|'library'|'journal'){this.view.set(v);this.selected.set(null);}
  newBook(){this.draft={title:'',author:'',genre:'',status:'Da leggere',rating:0,pages:0,page:0,cover:'',notes:''};this.dialog.set(true);}
  editBook(b:Book){this.draft={...b};this.dialog.set(true);}
  async saveBook(){if(!this.draft.title?.trim()||!this.draft.author?.trim())return;try{if(this.draft.id)await this.lib.updateBook(this.draft.id,this.draft);else await this.lib.addBook(this.draft);this.dialog.set(false);}catch{this.notice.set('Non è stato possibile salvare il libro.');}}
  async remove(b:Book){if(confirm(`Eliminare “${b.title}” e tutte le sue note?`)){await this.lib.deleteBook(b.id);this.selected.set(null);}}
  async toggleFavorite(b:Book){await this.lib.updateBook(b.id,{favorite:b.favorite?0:1});}
  async addEntry(){const b=this.selected();if(!b||!this.entryText.trim())return;await this.lib.addEntry(b.id,this.entryText.trim(),this.entryKind);this.entryText='';}
  async restore(e:Event){const input=e.target as HTMLInputElement;const f=input.files?.[0];input.value='';if(!f)return;if(!confirm('Sostituire tutti i dati attuali con quelli del backup?'))return;
    if(f.name.toLowerCase().endsWith('.folio')){this.backupFile=f;this.backupPassword='';return;} await this.restoreFile(f);
  }
  async restoreEncrypted(){if(!this.backupFile||!this.backupPassword)return;const ok=await this.restoreFile(this.backupFile,this.backupPassword);this.backupPassword='';if(ok)this.backupFile=null;}
  async restoreFile(f:File,password?:string){try{await this.lib.importDb(f,password);this.selected.set(null);this.notice.set('Backup ripristinato.');return true;}catch(err){this.notice.set(err instanceof Error?err.message:'Errore importazione');return false;}}
  coverStyle(b:Book){return b.cover?{'background-image':`url("${b.cover.replaceAll('"','%22')}")`}:{};}
  bookEntries(id:number){return this.lib.entries().filter(e=>e.book_id===id);}
  stars(n:number){return '★'.repeat(n)+'☆'.repeat(5-n);}
}
