export interface VaultRecord { version:1; salt:string; iv:string; data:string }
function b64(a:Uint8Array):string{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);}
function bytes(s:string):Uint8Array<ArrayBuffer>{return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
export function randomSalt(){return b64(crypto.getRandomValues(new Uint8Array(16)));}
export async function derive(password:string,salt:string):Promise<CryptoKey>{
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export function isVault(value:unknown):value is VaultRecord {
 if(!value||typeof value!=='object')return false;
 const v=value as Partial<VaultRecord>;
 return v.version===1&&typeof v.salt==='string'&&typeof v.iv==='string'&&typeof v.data==='string'&&v.salt.length===24&&v.iv.length===16;
}
export async function seal(raw:Uint8Array,key:CryptoKey,salt:string):Promise<VaultRecord>{
 const iv=crypto.getRandomValues(new Uint8Array(12)); 
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new Uint8Array(raw));
 return {version:1,salt,iv:b64(iv),data:b64(new Uint8Array(data))};
}
export async function openVault(record:VaultRecord,key:CryptoKey):Promise<Uint8Array<ArrayBuffer>>{
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(record.iv)},key,bytes(record.data)));
}
