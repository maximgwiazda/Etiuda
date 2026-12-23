// The identifiers the app mints for itself.

/* `n` random characters of a-z and 0-9, the first a letter: a scenario's id of digits alone would read as a place in the list. */
function randomChars(n){
  const a="abcdefghijklmnopqrstuvwxyz0123456789";
  let r=null;
  try{ r=crypto.getRandomValues(new Uint8Array(n)); }catch(e){ r=null; }
  let out="";
  for(let i=0;i<n;i++) out+=a[(r ? r[i] : Math.floor(Math.random()*256))%(i ? a.length : 26)];
  return out;
}
/* THE ID OF A REPLY, SCENARIO OR CATEGORY MADE HERE: random and nothing else. It travels in the desk's file and into the catalog that takes the reply, so it
   says neither when it was made nor that two of them were made by one person. All but a rescued reply's, which its edit's date makes (card-carry.js rescuedId). */
function uid(prefix){
  return prefix+randomChars(16); /* plant:uid-no-time */
}
/* A CATALOG'S ID: random, made once where the catalog is made and kept by every edition of it, never
   read off a name. The format's rule is 3 to 64 of a-z, 0-9 and the hyphen. */
function newCatalogId(){
  return "c-"+randomChars(16);
}
function slugCat(name){
  const s=String(name||"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,28);
  return "uc_"+(s||"custom");
}
export {
  uid,
  newCatalogId,
  slugCat,
};
