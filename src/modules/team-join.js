/* Asking to join: the empty desk and a bubble where a catalog is open.
   The shell keeps the request and says where it stands; this paints that answer and sends the agent's
   acts back. Joining leaves a catalog the desk already has loaded. Settings lists every team this desk is on with a way
   to leave it. A team is
   joined over the relay, by an invitation to the person's address or at the team's door: no code is shown, typed or read out,
   and no invitation is pasted. */
import { revisionBlocked } from "./revision.js";
import { eHost, eOnCatalogCopy } from "./host.js";
import { t, toast, uiLang, dateWords } from "./ui-lang.js";
import { esc } from "./esc.js";
import { wholeThingEmpty } from "./app-state.js";
import { agentName, accountName } from "./agent.js";
import { placeBubble, hangBubble } from "./bubble.js";
import { cutLeaves, dismissNode } from "./motion.js";
import { hooks } from "./hooks.js";
import { ICON_LOCK, ICON_DESK, ICON_LOOK, ICON_TEAM, ICON_CHEVRON_R } from "./icons.js";
import { nsGet } from "./storage.js";
import { openUpdatePage, updateOffered, watchOffer } from "./update-offer.js";
import { eNotice, dropNotice } from "./pack.js";
import { setStatsWithheld } from "./desk-stats.js";
import { v2TeamNameWhy } from "./catalog-v2.js";
import { plGenitive, plFirstName } from "./polish.js";

let joinNow=null;                 // the shell's last answer: {sealed:{file,team}|null, join:{...}|null, leads:[{team,print,admitted,lead,name?,folder,removed,policy}]}
let joinShut="";                  // the answer the agent last hid the bubble on
let joinMode="";                  // "" | "confirm": the invitation to the account's address, held on the page until it is answered
let joinOffer=null;               // {email:true, n, lead, name, team, until, leaves, origin, fromSel, onJoin, onCancel} for that invitation
let joinGate=null;                // door gate wired from main.js to avoid a signin.js <-> team-join.js import cycle
let pendingJoinLoad="";           // latest admission/opens catalog file held while the door stands
function joinDoorHolds(){
  return !!(joinGate && typeof joinGate.holds==="function" && joinGate.holds());
}
function whenJoinDoorOpens(fn){
  if(joinGate && typeof joinGate.whenOpen==="function"){ joinGate.whenOpen(fn); return; }
  fn();
}
function replayJoinLoad(){
  if(joinDoorHolds()) return;
  const file=pendingJoinLoad; pendingJoinLoad="";
  if(file && (wholeThingEmpty() || nsGet("Sample")==="1")) hooks.loadCatalogFromFolder(file,0);
}
let contentNow=null;              // {team, private:[ids], listed:[ids], teamCatalogPins:[pins], ownPins:[pins]} from teamJoin("content")
const contentHeard=[];
function onContentChanged(fn){ if(contentHeard.indexOf(fn)<0) contentHeard.push(fn); }
function contentChanged(){ contentHeard.slice().forEach(fn=>{ try{ fn(contentNow); }catch(e){} }); }
function normalizeContent(v){
  if(!v || typeof v!=="object") return null;
  const team=typeof v.team==="string"?v.team:"";
  return {
    team:team,
    away:v.away===true,
    private:Array.isArray(v.private)?v.private.map(String):[],
    listed:Array.isArray(v.listed)?v.listed.map(String):[],
    teamCatalogPins:Array.isArray(v.teamCatalogPins)?v.teamCatalogPins.map(String):[],
    ownPins:Array.isArray(v.ownPins)?v.ownPins.map(String):[]
  };
}
function setContentNow(v){
  const next=normalizeContent(v);
  if(!next) return null;
  const same=JSON.stringify(contentNow)===JSON.stringify(next);
  contentNow=next;
  if(!same) contentChanged();
  return contentNow;
}
function teamContentNow(){ return contentNow; }
/* A day counted now is kept off the lead's answer (desk-stats.js) where the catalog in use is marked private here, or is one the shell
   knows is the person's own. The mark on a day is never taken off, so nothing is marked on what the shell does not say. */
function inUseWithheld(){
  const cur=hooks.storedCatalog(), id=cur && cur.id ? String(cur.id) : "", pin=cur && cur.pin ? String(cur.pin) : "";
  if(!id || !contentNow) return false;
  return contentNow.private.indexOf(id)>=0 || (!!pin && contentNow.ownPins.indexOf(pin)>=0);
}
setStatsWithheld(inUseWithheld);
function teamContent(){
  if(!eHasJoin()) return Promise.resolve(null);
  let asked;
  try{ asked=Promise.resolve(eHost().teamJoin("content","","")); }
  catch(e){ asked=Promise.reject(e); }
  return asked.then(v=>setContentNow(v),()=>null);
}
/* The Library's rows go to the shell, which judges which may be named to the team leader; sent again only where they changed. */
let libraryToldAs="";
function tellLibrary(rows){
  if(!eHasJoin() || !contentNow || !contentNow.team) return Promise.resolve(null);
  const text=JSON.stringify(rows);
  if(text===libraryToldAs) return Promise.resolve(null); /* plant:library-tell-once */
  libraryToldAs=text;
  let asked;
  try{ asked=Promise.resolve(eHost().teamJoin("library",text,"")); }
  catch(e){ asked=Promise.reject(e); }
  return asked.then(v=>v,()=>{ libraryToldAs=""; return null; });
}
function markCatalogPrivate(id,on){
  id=String(id||"");
  if(!eHasJoin() || !id) return Promise.resolve(null);
  let asked;
  try{ asked=Promise.resolve(eHost().teamJoin("private",id,on?"on":"off")); }
  catch(e){ asked=Promise.reject(e); }
  return asked.then(v=>setContentNow(v),()=>null);
}
function eHasJoin(){
  const h=eHost();
  return !!h && typeof h.teamJoin==="function";
}
/* A failed call lets go of any invitation the page holds, and of what it shows. `before` sees the answer first and
   says whether it changed what the invitation shows. */
function joinAsk(op,file,name,before){
  if(!eHasJoin()) return Promise.resolve(null);
  let asked;
  try{ asked=Promise.resolve(eHost().teamJoin(op,file||"",name||"")); }
  catch(e){ asked=Promise.reject(e); }
  return asked.then(v=>joinTook(v,typeof before==="function"&&before(v)),()=>{
    const shown=joinMode!=="";
    dropInvite();
    if(shown) repaintJoin();
    return null;
  });
}
/* Lets go of every copy of an invitation the page holds. */
function dropInvite(){
  joinMode=""; joinOffer=null;
}
/* What the page still holds of an invitation, for the legs that check it lets go. */
function inviteHeld(){
  return {mode:joinMode, offer:joinOffer?Object.assign({},joinOffer):null};
}
/* Whether an invitation is held, or the join stands on screen as the empty desk's form or the bubble: what the tour gives way to. */
function joinStands(){
  if(joinMode!=="") return true;
  try{ return !!document.querySelector(".empty.e-join, #eTeamJoin:not(.e-gone)"); }catch(e){ return false; }
}
/* What follows the join on screen, told after each paint: the tour (tour.js), which steps behind it and starts only once it is gone. */
const joinHeard=[];
function onJoinPainted(fn){ if(joinHeard.indexOf(fn)<0) joinHeard.push(fn); }
function joinPainted(){ joinHeard.slice().forEach(fn=>{ try{ fn(); }catch(e){} }); }
/* What the empty desk and the bubble show: a sealed catalog, or a request under way. A join an administrator's order began is said by
   its own bubble and its row in the Library, so only the empty desk draws it here. */
function teamJoinShown(){
  if(joinMode!=="") return true;
  if(teamOrder()) return wholeThingEmpty();
  /* The sealed file of a team this desk was taken off, whose catalog is in use: that row and its bubble have said so. */
  if(joinNow && joinNow.sealed && !joinNow.join && !wholeThingEmpty() && heldOffTeam()===joinNow.sealed.team) return false;
  return !!joinNow && (!!joinNow.join || !!joinNow.sealed);
}
/* AN ADMINISTRATOR'S ORDER under way, as the shell says it: {team, name, leader, at, seen, from?: {team, name}} with `from` for a move; null
   where none is, and `invited` where the person's own Join of an invitation moved them. Who gave another is never told to this desk, so no
   word here says. */
function teamOrder(){ return (joinNow && joinNow.order) || null; }
const orderText=s=>typeof s==="string" && s.length<=120 && !/[\u0000-\u001f\u007f]/.test(s) ? s.trim() : "";
function orderTook(v){
  if(!v || typeof v!=="object" || !SEALED_ID_RE.test(String(v.team))) return null;
  const out={team:v.team, name:v2TeamNameWhy(v.name)==="" ? v.name : "", leader:orderText(v.leader), at:+v.at||0, seen:v.seen===true};
  if(v.from && SEALED_ID_RE.test(String(v.from.team))) out.from={team:v.from.team, name:v2TeamNameWhy(v.from.name)==="" ? v.from.name : ""};
  if(v.invited===true) out.invited=true;
  return out;
}
/* The catalog of the team an order let this desk into: {team, name, leader, file} until the page has taken it, {..., in:true} after. */
function arrivedTook(v){
  const o=orderTook(v);
  if(!o || (v.in!==true && !(typeof v.file==="string" && v.file))) return null;
  return Object.assign({team:o.team, name:o.name, leader:o.leader, at:o.at}, v.in===true ? {in:true} : {file:v.file});
}
let arrivedHeard=null, joinComes=null;
function onTeamArrived(fn){ arrivedHeard=fn; }
/* The joined team's catalog while the one in use is of a team that took this desk off, and this desk is on the joined one still. */
function joinComesNow(){
  return joinComes && heldOffTeam() && teamLeads().some(l=>l.team===joinComes.team && !l.removed && !l.off) ? joinComes : null; /* plant:join-comes-off */
}
/* True where a catalog is in use that the joined team's does not take the place of by itself: not the empty desk or the sample, which
   load it, nor the catalog of a team that took this desk off, which gives way to it. */
function keepsOwnCatalog(){ return !(wholeThingEmpty() || nsGet("Sample")==="1") && !heldOffTeam(); }
/* Told on every view of the team: {team, file} where the team's catalog can be opened and another stays in use, else null. */
let comesHeard=null;
function onTeamComes(fn){ comesHeard=fn; }
/* "in" once the page has taken that catalog, "seen" once its bubble is closed. */
function teamArrivedTold(step){ joinComes=null; return joinAsk("arrived",step); }
/* The name an order's team has of its own, "" where none is kept: then every sentence below is a whole one that names no team. */
function orderNamed(o){ return isDefaultName(o.name,o.leader) ? "" : o.name; }
const orderFill=(s,vals)=>String(s).replace(/\{(TEAM|NEW|OLD|LEADER|OLDLEAD)\}/g,(m,k)=>vals[k]);
/* WHAT A JOIN TAKES THE PERSON OFF, for the invitation's row and its confirm: `leaves` {name, leader} of the team left, `team` and `lead` those of
   the invitation. A whole sentence for each name that is not kept; "" where the Join moves nobody. */
function leavesSaid(leaves, team, lead){
  if(!leaves) return "";
  const old=isDefaultName(leaves.name, leaves.leader) ? "" : String(leaves.name||""), who=leadFull(leaves.leader), to=isDefaultName(team, lead) ? "" : String(team||"");
  const s=to
    ? old && who ? t("This account is on {OLD}, led by {OLDLEAD}. Joining {NEW} takes it off {OLD}, whose catalog stays in use until {NEW}'s arrives.")
      : old ? t("This account is on {OLD}. Joining {NEW} takes it off {OLD}, whose catalog stays in use until {NEW}'s arrives.")
      : who ? t("This account is on {OLDLEAD}'s team. Joining {NEW} takes it off that team, whose catalog stays in use until {NEW}'s arrives.")
      : t("This account is on another team. Joining {NEW} takes it off that team, whose catalog stays in use until {NEW}'s arrives.")
    : old && who ? t("This account is on {OLD}, led by {OLDLEAD}. Joining the new team takes it off {OLD}, whose catalog stays in use until the new team's arrives.")
      : old ? t("This account is on {OLD}. Joining the new team takes it off {OLD}, whose catalog stays in use until the new team's arrives.")
      : who ? t("This account is on {OLDLEAD}'s team. Joining the new team takes it off that team, whose catalog stays in use until the new team's arrives.")
      : t("This account is on another team. Joining the new team takes it off that team, whose catalog stays in use until the new team's arrives.");
  return orderFill(s,{OLD:old, OLDLEAD:who, NEW:to});
}
/* WHAT A JOIN OF THE TEAM THE PERSON LEADS TAKES THIS DESK OFF, for its row in Settings: `team` its own name or "", `leaves` {name, leader} of the
   team left, said by its leader where it has no name of its own. `noteam`: this desk is on no team, so none of its catalogs is spoken of. */
function ownLeavesSaid(leaves, team, noteam){
  if(!leaves) return "";
  const old=teamSaid(isDefaultName(leaves.name, leaves.leader) ? "" : String(leaves.name||""), leaves.leader), to=String(team||"");
  const s=noteam
    ? to ? old ? t("Joining {NEW} takes you off {OLD} on all your computers.")
        : t("Joining {NEW} takes you off your current team on all your computers.")
      : old ? t("Joining your own team takes you off {OLD} on all your computers.")
        : t("Joining your own team takes you off your current team on all your computers.")
    : to
    ? old ? t("Joining {NEW} takes this desk off {OLD}, whose catalog stays in use until {NEW}'s arrives.")
      : t("Joining {NEW} takes this desk off its present team, whose catalog stays in use until {NEW}'s arrives.")
    : old ? t("Joining your own team takes this desk off {OLD}, whose catalog stays in use until your team's arrives.")
      : t("Joining your own team takes this desk off its present team, whose catalog stays in use until your team's arrives.");
  return orderFill(s,{OLD:old, NEW:to});
}
/* The team left at a move, by its own name; the catalog in use where it has none. */
function orderFromSaid(o){
  const l=teamLeads().find(x=>x.team===o.from.team);
  return (l && teamNameOf(l)) || (isDefaultName(o.from.name,l ? l.lead : "") ? "" : o.from.name) || t("The current catalog");
}
/* The copywriter's words, here and in the bubbles below: the row of the team being joined, by its name and its sentence, what the bar and the
   empty desk say while nothing is loaded, and the row of the team a move leaves. */
function orderRowName(o){ return orderNamed(o) || t("New team"); }
function orderJoinTitle(o){ const n=orderNamed(o); return n ? orderFill(t("Joining {TEAM}"),{TEAM:n}) : t("Joining a team"); }
function orderJoinNote(o){
  const who=leadFull(o.leader);
  return who ? orderFill(t("The catalog arrives once {LEADER}'s Studio lets this computer in."),{LEADER:who})
    : t("The catalog arrives once the team leader's Studio lets this computer in.");
}
function orderLeavingNote(o){
  const n=orderNamed(o);
  return n ? orderFill(t("Leaving: stays in use until {NEW}'s catalog arrives."),{NEW:n}) : t("Leaving: stays in use until the new team's catalog arrives.");
}
/* The team this desk was taken off whose catalog is still in use: {team, name}, else null. catalog-offer.js hands the two in: the answer, and a
   promise settling once it can be told after a start. */
let heldOffAsk=null, heldOffKnown=null;
function onHeldOff(ask,known){ heldOffAsk=ask; heldOffKnown=known; }
function heldOffTeam(){ const h=heldOffAsk ? heldOffAsk() : null; return h ? h.team : ""; }
/* ONE BUBBLE OF THESE AT A TIME, at the catalog's name, said until Close, which the shell keeps: added or moved; once that team's catalog is in
   use, that it is; taken off with no new team, that the catalog in use stays as it is. A notice asks nothing, so it holds no gap. It waits
   for the door, the tour and an offer standing at the same place. */
let orderUp="", orderTimer=0;
const orderShut=new Set();
function goneParts(){
  const leads=teamLeads();
  /* Said of a taking off already closed, or of a team this desk is on again: a later one is said afresh. */
  leads.forEach(l=>{ if(l.goneSeen || !(l.removed || l.off)) orderShut.delete("gone|"+l.team); });
  if(!leads.length || !leads.every(l=>l.removed || l.off) || teamOrder() || joinNow.join || joinNow.arrived) return null;
  const team=heldOffTeam(), l=leads.find(x=>x.team===team && !x.goneSeen), name=l ? teamNameOf(l) : "";
  return l ? {id:"eTeamRemoved", key:"gone|"+team, title:name ? orderFill(t("{TEAM} no longer includes this desk"),{TEAM:name}) : t("The team no longer includes this desk"),
    line:t("The catalog stays in use as it is, with no new revisions."), told:()=>joinAsk("gone-seen",team)} : null;
}
function orderParts(){
  const a=joinNow && joinNow.arrived, o=teamOrder();
  if(a && a.in){
    const n=orderNamed(a);
    return {key:"in|"+a.at+"|"+a.team, title:n ? orderFill(t("{TEAM} is in use"),{TEAM:n}) : t("The team's catalog is in use"), line:t("This computer joined the team."), told:()=>teamArrivedTold("seen")};
  }
  if(!o) return goneParts();
  if(o.seen) return null;
  const who=leadFull(o.leader), n=orderNamed(o), old=o.from ? orderFromSaid(o) : "";
  const said=o.from
    ? {title:n ? orderFill(t("Moved to {NEW}"),{NEW:n}) : t("Moved to another team"),
       line:o.invited ? orderFill(n ? t("{OLD} stays in use until {NEW}'s catalog arrives.") : t("{OLD} stays in use until the new team's catalog arrives."),{OLD:old, NEW:n})
         : n ? orderFill(t("By an administrator. {OLD} stays in use until {NEW}'s catalog arrives."),{OLD:old, NEW:n})
         : orderFill(t("By an administrator. {OLD} stays in use until the new team's catalog arrives."),{OLD:old})}
    : {title:n ? orderFill(t("Added to {TEAM}"),{TEAM:n}) : t("Added to a team"),
       line:o.invited ? orderJoinNote(o)
         : who ? orderFill(t("By an administrator. Its catalog arrives once {LEADER}'s Studio lets this computer in."),{LEADER:who})
         : t("By an administrator. Its catalog arrives once the team leader's Studio lets this computer in.")};
  return Object.assign(said,{key:o.at+"|"+o.team, told:()=>joinAsk("order-seen",String(o.at))});
}
function syncOrder(){
  if(typeof document==="undefined" || typeof document.getElementById!=="function") return;
  clearTimeout(orderTimer); orderTimer=0;
  const p=orderParts(), id=(p && p.id) || "eTeamOrder", want=p && !orderShut.has(p.key) ? p.key+"|"+uiLang() : "", up=document.getElementById(id);
  if(want===orderUp && (!want || (up && !up.classList.contains("e-gone")))) return;
  closeTeamBubble("eTeamOrder"); closeTeamBubble("eTeamRemoved");
  orderUp="";
  if(!want) return;
  const at=document.getElementById("catNow"), offer=document.getElementById("eCatalogOffer");
  if(joinDoorHolds() || (typeof hooks.tourActive==="function" && hooks.tourActive()) || (offer && !offer.classList.contains("e-gone")) || !at || typeof at.getClientRects!=="function" || !at.getClientRects().length){
    orderTimer=setTimeout(syncOrder,2000);
    if(orderTimer && orderTimer.unref) orderTimer.unref();
    return;
  }
  const shut=()=>{ orderShut.add(p.key); closeTeamBubble(id); orderUp=""; p.told(); };
  const b=openTeamBubble({id:id, labelId:"eoTitle", cls:"e-order-bub", role:"status", hang:true, origin:()=>document.getElementById("catNow"),
    html:'<h3 id="eoTitle">'+esc(p.title)+'</h3><p class="ec-sub">'+esc(p.line)+'</p>'
      +'<div class="tour-actions"><button type="button" class="btn primary" id="eoClose">'+esc(t("Close"))+'</button></div>',
    onClose:()=>{ if(orderUp===want) orderUp=""; }, onEscape:shut});
  if(!b) return;
  orderUp=want;
  b.wrap.querySelector("#eoClose").onclick=shut;
}
/* Whose catalog is in use is told by its signer's print, which a start works out late: asked again once it is known. */
function syncOrderKnown(){
  syncOrder();
  if(heldOffKnown && teamLeads().some(l=>l.removed || l.off)) heldOffKnown().then(()=>{ syncOrder(); if(joinNow && joinNow.sealed && !joinNow.join) paintJoin(); });
}
function teamCanJoin(){
  const unkept=!!(joinNow && joinNow.join && joinNow.join.unkept===true);
  const left=!!(joinNow && joinNow.join && (joinNow.join.left===true || joinNow.join.keeps===false || joinNow.join.withdrawn===true));
  return eHasJoin() && (unkept || left || !(joinNow && joinNow.join));
}
/* The leads this desk trusts, as the shell last said them. */
function teamLeads(){ return ((joinNow&&joinNow.leads)||[]).slice(); }
/* True while the shell has not yet said which teams this desk is on. */
function teamsUnheard(){ return !joinNow && eHasJoin(); }
/* The name the lead signed into a team's file, where v2TeamNameWhy takes it, else ""; a name that is only a default for that lead is none. */
function teamNameOf(l){
  let ok=false;
  ok=!!l && v2TeamNameWhy(l.name)===""; /* plant:page-team-name */
  return ok && !isDefaultName(l.name, l.lead) ? l.name : "";
}
/* A lead's full name from the one a door or an invitation gave, "Family, Given" turned round; "" where there is none. */
function leadFull(lead){
  const s=String(lead||"").replace(/\s+/g," ").trim(), comma=s.indexOf(",");
  return comma>0 ? (s.slice(comma+1).trim()+" "+s.slice(0,comma).trim()).trim() : s; /* plant:lead-full-comma */
}
/* Whether `name` is a default for a team `lead` leads, in either language, as it is drawn today or was from the first name alone. */
function isDefaultName(name, lead){
  const who=leadFull(lead), first=who.split(" ")[0];
  return !!first && [who+"'s team", "Zespół: "+who, first+"'s team", "Zespół "+plGenitive(plFirstName(first)), "Zespół "+first].includes(String(name).trim());
}
/* A TEAM NEVER RENAMED STORES NO NAME, and each reader draws the default in its own language from its lead's full name: this form stands
   alone, on a row, a tile or a heading; teamSaid is the one inside a sentence. "" with no lead's name. Never sent or kept. */
function teamDefaultName(lead){
  const who=leadFull(lead);
  return who ? t("{LEAD}'s team").split("{LEAD}").join(who) : ""; /* plant:team-default */
}
/* The team inside a sentence: its own name, else the default, which a Polish sentence takes as the lead's name alone in quotation
   marks, since it says "zespół" itself; "" where neither is known. */
function teamSaid(name,lead){
  const who=leadFull(lead);
  const drawn=who && uiLang()==="pl" ? "\u201E"+who+"\u201D" : teamDefaultName(lead); /* plant:team-default-pl */
  return name || drawn; /* plant:team-fill-own */
}
/* {TEAM} in sentence `s`, already in the interface's language, filled as teamSaid says it; "" where it knows no name. */
function teamFill(s,name,lead){
  const said=teamSaid(name,lead);
  return said ? String(s).split("{TEAM}").join(said) : "";
}
/* How the desk names a team: its own name, else the default from the lead's name a door or an invitation gave, else Team. */
function teamTitle(l){
  return teamNameOf(l) || teamDefaultName(l&&l.lead) || t("Team"); /* plant:team-title-fallback */
}
function relayDesk(){ return !!(joinNow&&joinNow.onRelay===true); }
function teamPolicySaid(){ return ((joinNow&&joinNow.policySaid)||[]).slice(); }
/* The same, asked of the shell now: a page that never showed the join has no answer to read. [] where there is none. */
function leadsNow(){
  if(!eHasJoin()) return Promise.resolve([]);
  try{ return Promise.resolve(eHost().teamJoin("leads")).then(v=>(v&&Array.isArray(v.leads))?v.leads:[],()=>[]); }
  catch(e){ return Promise.resolve([]); }
}
/* A key in four groups of four, as it is written in a sentence about one. */
function leadKeyText(print){ return String(print||"").replace(/(.{4})(?=.)/g,"$1 "); }
/* The request as the page shows it. An invitation names its lead. */
function joinShown(j){
  if(!j || !(j.file||j.state)) return null;
  const row={file:String(j.file||""),state:String(j.state||""),
    asked:+j.asked||0,name:String(j.name||""),team:String(j.team||"")};
  if(j.invite && typeof j.invite==="object") row.invite=Object.assign({lead:String(j.invite.lead||""),relay:String(j.invite.relay||"")},
    j.invite.open===true ? {open:true} : {}, j.invite.door===true ? {door:true} : {});
  if(j.withdrawn===true) row.withdrawn=true;
  if(j.withdrawing===true) row.withdrawing=true;
  if(j.unkept===true) row.unkept=true;
  if(j.full===true) row.full=true;
  if(j.readonly===true) row.readonly=true;
  if(j.keeps===false) row.keeps=false;
  if(j.left===true) row.left=true;
  return row;
}
/* The head the shell read, or nothing. A head that is not this shape is left off so the row stays as it was. */
function headKept(h){
  if(!h || typeof h!=="object") return null;
  const edition=typeof h.edition==="string"?h.edition:"", published=typeof h.published==="string"?h.published:"";
  if(edition.length<1 || edition.length>120 || published.length<1 || published.length>80 || !Number.isFinite(h.t)) return null;
  if(/[\u0000-\u001f\u007f]/.test(edition+published)) return null;
  const kept={edition:edition, published:published, t:h.t};
  const list=headEntriesKept(h.editions), named=list ? headNamed(list, edition, published) : null;
  if(named){ kept.editions=list; kept.catalog=named.catalog; }
  return kept;
}
/* Each catalog's entry the shell kept, or nothing where one is not that shape, so the note says only what it said before. */
function headEntriesKept(list){
  if(!Array.isArray(list) || !list.length || list.length>64) return null;
  const out=[], ids=new Set();
  for(const e of list){
    if(!e || typeof e!=="object" || typeof e.catalog!=="string" || e.catalog.length<1 || e.catalog.length>200 || ids.has(e.catalog)
      || !Number.isInteger(e.rev) || typeof e.edition!=="string" || typeof e.published!=="string" || e.edition.length>120
      || e.published.length>80 || /[\u0000-\u001f\u007f]/.test(e.catalog+e.edition+e.published)) return null;
    ids.add(e.catalog);
    out.push({catalog:e.catalog, rev:e.rev, edition:e.edition, published:e.published, newer:e.newer===true});
  }
  return out;
}
/* The entry the row's edition and date came from. The shell names the catalog in use where the head lists it, else the
   greatest rev, the last of a tie; two catalogs published on one day share both, so the catalog this page holds decides. */
function headNamed(list, edition, published){
  const same=list.filter(e=>e.edition===edition && e.published===published);
  if(same.length<2) return same[0]||null;
  const c=typeof window!=="undefined" && window.E_CATALOG && typeof window.E_CATALOG==="object" ? String(window.E_CATALOG.id||"") : "";
  let pick=same.filter(e=>e.catalog===c)[0]||null;
  if(!pick) for(const e of same) if(!pick || e.rev>=pick.rev) pick=e;
  return pick;
}
/* The lapse the shell judged for a relay team past its grant, or nothing: a team inside its grant sends none. */
const LAPSE_STEPS=["grace","read-only","lapsed","gone","unknown","ended"];
const instantOk=v=>v===null || Number.isSafeInteger(v);
function lapseKept(v){
  if(!v || typeof v!=="object" || LAPSE_STEPS.indexOf(v.step)<0 || !instantOk(v.until) || !instantOk(v.readOnly) || !instantOk(v.swept)) return null;
  if(v.step==="grace" && (v.until===null || v.readOnly===null)) return null;
  return {step:v.step, until:v.until, readOnly:v.readOnly, swept:v.swept, seen:v.seen===true};
}
/* The one line a team member is told of a lapse, at every step but "ended" (lapseNote); the team leader's own notices are Studio's. */
const LAPSE_LINE="The team is paused.";
/* The team's row in Settings says it, for as long as the lapse lasts. A team ended on its relay says that instead. */
function lapseNote(lapse){
  if(lapse && lapse.step==="ended") return t("This team has ended. Its members were moved to another team leader."); /* plant:lapse-ended-words */
  return t(LAPSE_LINE);
}
/* Why a move of this team's members left this desk on it: machine policy holds it here, or the new team leader did not let it in. */
function moveHeldNote(why){
  if(why==="policy") return t("This team now has another team leader, but the organisation's IT policy keeps this computer with the previous one. The organisation's IT department can change that.");
  return t("This team now has another team leader, who has not admitted this computer yet. Ask the new team leader to admit it.");
}
/* A conflict copy the relay channel kept on this computer beside the team's edition, never sent: one sentence a copy, by its file name,
   for the three the shell names, then one sentence counting the rest. */
function keptApartNotes(l){
  const out=(Array.isArray(l&&l.keptApart)?l.keptApart:[]).filter(f=>typeof f==="string"&&f).map(f=>
    t("{FILE} was not sent to the team: the team's revision had changed in the meantime, from another computer or from an earlier send of this one. It is kept beside the catalog in the team's folder on this computer, and can be opened and published again if it is the revision wanted.").split("{FILE}").join(f));
  const more=l&&Number.isSafeInteger(l.keptApartMore)&&l.keptApartMore>0?l.keptApartMore:0;
  if(out.length&&more) out.push(t("More files kept the same way: {N}.").split("{N}").join(String(more))); /* plant:kept-apart-more-shown */
  return out;
}
const lapseKey=l=>l.team+"|"+l.lapse.until+(l.lapse.step==="ended" ? "|ended" : "");
/* A lapse stands as a word beside the catalog's name for as long as it lasts, its bubble once (revision.js). */
function syncLapseNotice(){
  const l=((joinNow&&joinNow.leads)||[]).filter(x=>x.lapse)[0]||null;
  revisionBlocked("paused", l ? {key:lapseKey(l), ended:l.lapse.step==="ended", unknown:l.lapse.step==="unknown", read:l.lapse.seen,
    seen:()=>joinAsk("lapse-seen", l.team, l.lapse.step)} : null); /* plant:lapse-once */
}
/* The team's lead key seen in two hands, as the shell keeps it: "two" where the desk follows neither successor, "later"
   where a key it followed on was handed on again. The copywriter's words, the first sentence the notice's lead. */
function forkKept(v){
  if(!v||typeof v!=="object"||(v.kind!=="two"&&v.kind!=="later")) return null;
  const o={kind:v.kind,seen:v.seen===true};
  if(typeof v.key==="string"&&/^[0-9a-f]{64}$/.test(v.key)) o.key=v.key;
  return o;
}
/* The notice is one per fork key. Without a key it stays one per team and kind, as a row that names none still can. */
function forkNoteKey(x){
  let k=x.team+"|"+(x.fork&&x.fork.kind);
  if(x.fork&&typeof x.fork.key==="string"&&/^[0-9a-f]{64}$/.test(x.fork.key)) k=x.fork.key; /* plant:fork-note-key */
  return k;
}
function syncForkNotice(){
  const l=((joinNow&&joinNow.leads)||[]).filter(x=>x.fork)[0]||null;
  revisionBlocked("fork", l ? {key:forkNoteKey(l), later:l.fork.kind==="later", read:l.fork.seen,
    seen:()=>joinAsk("fork-seen", l.team)} : null);
}
/* Left behind by a handover to a key with a box of its own and the key change after it, as the shell keeps it; a sign-in in the
   browser brings the key. The copywriter's words, the first sentence the notice's lead. */
let strandedUp="";
const strandedDismissed=new Set();
function syncStrandedNotice(){
  if(typeof document==="undefined" || typeof document.getElementById!=="function") return;
  const l=((joinNow&&joinNow.leads)||[]).filter(x=>x.stranded && !x.stranded.seen && !strandedDismissed.has(x.team))[0]||null;
  const want=l?l.team:"", up=document.getElementById("eTeamStranded");
  if(want===strandedUp && (!want || up)) return;
  if(up) dropNotice(up);
  strandedUp=want;
  if(!l) return;
  eNotice("eTeamStranded", t("The team's keys were replaced while this computer was away, so it can no longer open the team's catalog."),
    t("Sign in again in the browser to get the new ones. The team leader needs to do nothing. Until then it shows the last revision it received."), ()=>{
      strandedDismissed.add(want);
      if(strandedUp===want) strandedUp="";
      joinAsk("stranded-seen", want);
    }, {label:t("Sign in again"), run:()=>{ if(joinGate && typeof joinGate.again==="function") joinGate.again(); }});
}
/* A file of the team is newer than this version reads, as the shell keeps it for this run; the button where a release is offered. */
let newerUp="";
const newerDismissed=new Set();
function syncNewerNotice(){
  if(typeof document==="undefined" || typeof document.getElementById!=="function") return;
  const l=((joinNow&&joinNow.leads)||[]).filter(x=>x.newer && !x.newer.seen && !newerDismissed.has(x.team))[0]||null;
  const offer=l?updateOffered():"";
  const want=l?l.team+"|"+offer:"", up=document.getElementById("eTeamNewer");
  if(want===newerUp && (!want || up)) return;
  if(up) dropNotice(up);
  newerUp=want;
  if(!l) return;
  const done=()=>{
    newerDismissed.add(l.team);
    newerUp="";
    joinAsk("newer-seen", l.team);
  };
  eNotice("eTeamNewer", t("This team's changes need a newer version of Etiuda Desk."), t("They will arrive after the update."), done,
    offer ? {label:t("See what's new"), open:"update", run:()=>{ done(); openUpdatePage(); }} : null);
}
/* The team's file names a relay this build does not use: the copywriter's two sentences. */
function relayElsewhereWords(l){
  const name=teamNameOf(l); /* plant:elsewhere-words-name */
  const w={lead:teamFill(t("{TEAM} uses a service this version of Etiuda Desk does not support, so this desk no longer receives its updates."),name,l&&l.lead),
    body:t("Ask the team leader for a new invitation.")};
  if(!w.lead) w.lead=t("This team uses a service this version of Etiuda Desk does not support, so this desk no longer receives its updates.");
  return w;
}
/* The team's row in Settings says both, for as long as the file names that relay. */
function relayElsewhereNote(l){ const w=relayElsewhereWords(l); return w.lead+" "+w.body; }
/* And a notice, once a run for each such team: Dismiss takes it down for that run; the row still says it. */
let elsewhereUp="";
const elsewhereDismissed=new Set();
function syncRelayElsewhere(){
  if(typeof document==="undefined" || typeof document.getElementById!=="function" || typeof document.createElement!=="function") return;
  const l=((joinNow&&joinNow.leads)||[]).filter(x=>x.relayElsewhere===true && !elsewhereDismissed.has(x.team))[0]||null;
  const want=l?l.team:"", up=document.getElementById("eTeamElsewhere");
  if(want===elsewhereUp && (!want || up)) return;
  if(up) dropNotice(up);
  elsewhereUp=want;
  if(!l) return;
  const w=relayElsewhereWords(l);
  eNotice("eTeamElsewhere", w.lead, w.body, ()=>{
      elsewhereDismissed.add(want);
      if(elsewhereUp===want) elsewhereUp="";
    });
}
function joinTook(v,changed){
  const s=v&&typeof v==="object"?v:{};
  const was=JSON.stringify(joinNow);
  joinNow={sealed:s.sealed&&s.sealed.file?{file:String(s.sealed.file),team:String(s.sealed.team||"")}:null,
           join:joinShown(s.join),
           /* The shell's sentences for what machine policy set and this desk cannot use, as text in the desk's language. */
           policySaid:Array.isArray(s.policySaid)?s.policySaid.filter(x=>typeof x==="string"&&x).map(String):[],
           leads:Array.isArray(s.leads)?s.leads.filter(l=>l&&l.team).map(l=>{
             const row={team:String(l.team),print:String(l.print||""),
               admitted:l.admitted===true,lead:String(l.lead||""),folder:String(l.folder||""),
               removed:l.removed===true,policy:l.policy===true};
             if(l.waiting===true) row.waiting=true;
             if(v2TeamNameWhy(l.name)==="") row.name=l.name; /* plant:team-name-took */
             if(l.otherLead===true) row.otherLead=true;
             if(typeof l.relay==="string" && l.relay) row.relay=String(l.relay);
             if(l.relayRemoved===true) row.relayRemoved=true;
             if(l.relayElsewhere===true) row.relayElsewhere=true; /* plant:elsewhere-kept */
             const head=headKept(l.head);
             if(head) row.head=head;
             const lapse=lapseKept(l.lapse);
             if(lapse) row.lapse=lapse;
             if(l.moveHeld==="policy"||l.moveHeld==="turned") row.moveHeld=l.moveHeld; /* plant:move-held-kept */
             if(l.asking===true) row.asking=true;
             const fork=forkKept(l.fork);
             if(fork) row.fork=fork;
             if(l.stranded && typeof l.stranded==="object") row.stranded={seen:l.stranded.seen===true};
             if(l.newer && typeof l.newer==="object") row.newer={seen:l.newer.seen===true};
             const keptApart=Array.isArray(l.keptApart)?l.keptApart.filter(f=>typeof f==="string"&&f&&f.length<=200).map(String).slice(0,3):[];
             if(keptApart.length) row.keptApart=keptApart; /* plant:kept-apart-kept */
             if(keptApart.length && Number.isSafeInteger(l.keptApartMore) && l.keptApartMore>0) row.keptApartMore=l.keptApartMore; /* plant:kept-apart-more-kept */
             if(l.awaitsEdition===true) row.awaitsEdition=true;
             if(l.off===true) row.off=true;
             if(l.goneSeen===true) row.goneSeen=true;
             if(l.leavesAll===true) row.leavesAll=true;
             return row;
           }):[]};
  const order=orderTook(s.order), arrived=arrivedTook(s.arrived);
  if(order) joinNow.order=order;
  if(arrived) joinNow.arrived=arrived;
  /* Admitted: an empty desk loads the catalog the invitation named. A desk that already has one keeps it, but where the one in use is of a team
     that took this desk off: the joined team's then takes its place between conversations, as one an order brings does. */
  const comes=[s.joined,s.opens].find(x=>x && typeof x.file==="string" && x.file);
  if(comes) joinComes={team:String(comes.team), file:comes.file};
  if(s.joined && s.joined.file){
    closeJoinBubble();
    if(wholeThingEmpty() || nsGet("Sample")==="1"){
      let waitAdmit=false;
      if(joinDoorHolds()){ pendingJoinLoad=String(s.joined.file); whenJoinDoorOpens(replayJoinLoad); waitAdmit=true; } /* plant:join-admit-door */
      if(!waitAdmit) hooks.loadCatalogFromFolder(String(s.joined.file),0);
    }
  }
  /* A relay team's catalog the shell can now open, at admission, opens the same way. */
  else if(s.opens && typeof s.opens.file==="string" && s.opens.file && (wholeThingEmpty() || nsGet("Sample")==="1")){
    let waitOpens=false;
    if(joinDoorHolds()){ pendingJoinLoad=String(s.opens.file); whenJoinDoorOpens(replayJoinLoad); waitOpens=true; } /* plant:join-opens-door */
    if(!waitOpens){
      hooks.loadCatalogFromFolder(s.opens.file,0); /* plant:opens-load */
    }
  }
  syncLapseNotice();
  syncRelayElsewhere(); /* plant:elsewhere-notice */
  syncForkNotice();
  syncStrandedNotice();
  syncNewerNotice();
  if(s.onRelay===true) joinNow.onRelay=true;
  if(s.share && typeof s.share==="object" && s.share.team){
    joinNow.share={
      team:String(s.share.team),
      inbox:Number(s.share.inbox)||0,
      teammates:Array.isArray(s.share.teammates)
        ? s.share.teammates.filter(x=>x&&x.id).map(x=>({id:String(x.id), name:String(x.name||x.id)}))
        : [],
    };
    if(s.share.kept && typeof s.share.kept==="object" && !Array.isArray(s.share.kept)){
      const kept={};
      Object.keys(s.share.kept).forEach(card=>{
        const rows=Array.isArray(s.share.kept[card]) ? s.share.kept[card].filter(x=>x&&x.id&&x.at).map(x=>({id:String(x.id), name:String(x.name||x.id), at:String(x.at)})) : [];
        if(rows.length) kept[card]=rows;
      });
      joinNow.share.kept=kept;
    }
    if(s.share.off===true) joinNow.share.off=true;
  }
  if(changed===true || JSON.stringify(joinNow)!==was) paintJoin();
  syncOrderKnown();
  if(arrivedHeard) arrivedHeard(arrived || joinComesNow()); /* plant:join-comes */
  /* One an order brings loads by itself. */
  if(comesHeard) comesHeard(comes && keepsOwnCatalog() && ![arrived,order].some(x=>x && x.team===comes.team) ? {team:String(comes.team), file:comes.file} : null,
    Array.isArray(s.leads) ? joinNow.leads.filter(l=>!l.removed && !l.off).map(l=>l.team) : null);
  if(JSON.stringify(joinNow)!==was || (s.joined && s.joined.file)) teamContent();
  return joinNow;
}
function noteCatalogCopy(m){
  toast(m && m.lead===true ? "At the request of the team leader's Studio, a copy of the catalog in use here was sent to the team leader alone." : "At the request of the team leader's Studio, a copy of the catalog in use here was sent to the team.");
}
function wireTeamJoin(gate){
  if(gate!==undefined) joinGate=(gate && typeof gate.holds==="function") ? gate : null;
  if(!eHasJoin()) return;
  watchOffer(syncNewerNotice);
  if(typeof eHost().onTeamJoin==="function") eHost().onTeamJoin(joinTook);
  if(typeof eHost().onCatalogCopy==="function") eOnCatalogCopy(noteCatalogCopy);
  /* The shell asks again where what it may send has changed, the team's key arriving included. */
  if(typeof eHost().onStatsAsk==="function") eHost().onStatsAsk(()=>{ teamContent(); });
  joinAsk("state");
  teamContent();
}
function paintJoin(){
  const email=joinMode==="confirm" && !!(joinOffer&&joinOffer.email);
  if(joinDoorHolds() && !email){ closeJoinBubble(); whenJoinDoorOpens(paintJoin); return; }
  /* The sample's offer gives way to a confirm, as to the bubble. */
  if(joinMode==="confirm" && typeof document!=="undefined" && typeof document.getElementById==="function"){ const offer=document.getElementById("eCatalogOffer"); if(offer) dismissNode(offer); }
  if(wholeThingEmpty() && !(email && joinDoorHolds())){ closeJoinBubble(); hooks.render(); joinPainted(); return; }
  if(teamJoinShown() && JSON.stringify(joinNow)!==joinShut) openJoinBubble();
  else if(!teamJoinShown()) closeJoinBubble();
  joinPainted();
}
function repaintJoin(){
  if(wholeThingEmpty()){ closeJoinBubble(); hooks.render(); joinPainted(); return; }
  paintJoin();
}
function clearJoinAsk(){
  dropInvite();
  repaintJoin();
}
/* THE CONFIRM, the copywriter's words: three lines of what the lead will see, and the whole statement one press away. */
function joinSeeLines(){
  return [t("Every catalog this desk uses, with its content and changes, for the team leader to copy"),
    t("This desk by name. How it uses each team catalog, unless the organisation shows figures for the whole team only"), t("Nothing of a catalog marked Private, not even that it is used")];
}
function joinFullStatement(lead){
  const out=[t("{LEAD} sees every catalog this desk uses, its content included, and this desk's changes to it: personal catalogs as well as team catalogs.").split("{LEAD}").join(lead||t("The team leader")),
    t("The team leader's Studio can copy any of them at any time, without asking here. A team catalog's copy is encrypted for the team, a personal catalog's for the team leader alone."),
    t("The team leader's Studio lists this desk by name, with its catalog, revision and reporting period, and when it was last seen. A Private catalog is not shown. The desk stays listed after it stops reporting."),
    t("Its usage counts are encrypted for the team leader: how often each reply is used, in which languages and on which day last, which follows which, the scenarios chosen, and how many searches find nothing. The team leader sees them for any days chosen since joining, for the whole team, and for each person, all their computers together, unless the organisation shows figures for the whole team only. They come from team catalogs and copies made from them, none from a Private catalog.")];
  return out;
}
const SEALED_ID_RE=/^t-[0-9a-f]{16}$/;
/* A team's name for the confirm: the one the invitation carries, else that of a team this desk already knows; never the id. */
function confirmTeamName(o){
  const said=typeof o.name==="string" && !SEALED_ID_RE.test(o.name) && v2TeamNameWhy(o.name)==="" && !isDefaultName(o.name, o.lead) ? o.name : "";
  if(said) return said;
  const known=teamLeads().filter(l=>l.team===o.team)[0];
  return known ? teamNameOf(known) : "";
}
/* A lead's Accept that waits for this account's press, the row's own sentence: who accepted and which team; one passed to the licence's
   owner says Join sends the request to the owner; one on no team names none, nothing standing in for it. */
function offeredWho(lead, team, passed){
  if(passed) return lead ? t("This request needs the licence owner's approval: {OWNER}. Select Join to send it.").split("{OWNER}").join(lead) : t("This request needs the licence owner's approval. Select Join to send it."); /* plant:confirm-passed */
  if(!team) return lead ? t("{LEAD} has accepted this account's request.").split("{LEAD}").join(lead) : t("The team leader has accepted this account's request.");
  return (lead ? t("{LEAD} has accepted the request to join {TEAM}.").split("{LEAD}").join(lead) : t("The team leader has accepted the request to join {TEAM}.")).split("{TEAM}").join(team);
}
/* The confirm's parts for an invitation to the account's address (`until` as the row says it). */
function joinConfirmParts(o){
  const lead=String(o.lead||"").trim(), team=confirmTeamName(o) || (o.team && !o.passed ? teamSaid("", o.lead) : ""), email=o.email===true;
  let title=team ? t("Join {TEAM}?").split("{TEAM}").join(team) : t("Join this team?");
  if(o.left) title=(team ? t("This desk left {TEAM} on {DATE}. Join it again?").split("{TEAM}").join(team) : t("This desk left this team on {DATE}. Join it again?")).split("{DATE}").join(leftDay(o.left));
  const line=leavesSaid(o.leaves, o.name, o.lead), acts=[["back",t("Cancel")],["invite",t("Confirm"),false,"primary"]];
  return {confirm:true, title:title, line:line, initial:lead ? Array.from(lead)[0].toUpperCase() : "",
    who:o.offered ? offeredWho(lead, team, o.passed===true) : lead ? t("{LEAD} invites this account.").split("{LEAD}").join(lead) : t("This account is invited."), /* plant:confirm-offered */
    later:!lead && !team && !o.offered ? t("The team and its team leader are shown once the team leader confirms this account's address.") : "",
    sub:email && o.until && !o.passed /* plant:confirm-passed-sub */ ? t(o.offered ? "Join by {DATE}." : "Open until {DATE}.").split("{DATE}").join(o.until) : "",
    head:lead ? t("What {LEAD} will see").split("{LEAD}").join(lead) : t("What the team leader will see"),
    see:joinSeeLines(), full:joinFullStatement(lead), acts:acts};
}
let joinFullSeq=0;
/* The confirm drawn, the same in the bubble and the empty desk's panel; the statement starts closed every time. */
function joinConfirmHtml(p,titleId,panel){
  const fullId="ejFull"+(++joinFullSeq), more=t("Everything the team leader can see");
  return '<h3'+(titleId?' id="'+titleId+'"':'')+' class="jx-t" tabindex="-1">'+esc(p.title)+'</h3>'
    +'<div class="jx-who"><span class="jx-disc" aria-hidden="true">'+(p.initial?esc(p.initial):ICON_TEAM)+'</span><p>'+esc(p.who)+(p.sub?'<small>'+esc(p.sub)+'</small>':'')+'</p></div>'
    +(p.line?'<p class="jx-line">'+esc(p.line)+'</p>':'')
    +(p.later?'<p class="jx-line">'+esc(p.later)+'</p>':'')
    +'<div class="jx-sep"></div><p class="jx-head">'+esc(p.head)+'</p>'
    +'<ul class="jx-see">'+p.see.map((s,i)=>'<li>'+[ICON_LOOK,ICON_DESK,ICON_LOCK][i]+'<span>'+esc(s)+'</span></li>').join("")+'</ul>' /* plant:relay-confirm-disclosure */
    +'<button type="button" class="jx-more" aria-expanded="false" aria-controls="'+fullId+'"><span>'+esc(more)+'</span>'+ICON_CHEVRON_R+'</button>'
    +'<div class="jx-full" id="'+fullId+'" role="region" aria-label="'+esc(more)+'" hidden>'+p.full.map(s=>'<p>'+esc(s)+'</p>').join("")+'</div>'
    +'<div class="'+(panel?'jx-acts':'tour-actions')+'">'+p.acts.map(a=>'<button type="button" class="btn'+(a[3]?' '+a[3]:'')+'" data-join="'+a[0]+'">'+esc(a[1])+'</button>').join("")+'</div>';
}
/* "Everything the team leader can see" opens the statement in place and reads "Show less"; `moved` places the bubble again. */
function wireJoinMore(root,moved){
  const b=root && typeof root.querySelector==="function" ? root.querySelector(".jx-more") : null;
  if(!b) return;
  b.onclick=()=>{
    const open=b.getAttribute("aria-expanded")!=="true", full=root.querySelector(".jx-full"), w=b.querySelector("span");
    b.setAttribute("aria-expanded",open?"true":"false");
    if(full) full.hidden=!open;
    if(w) w.textContent=t(open?"Show less":"Everything the team leader can see");
    if(typeof moved==="function") moved();
  };
}
/* The day a desk left a team; the shell's ISO text where it is no date. */
function leftDay(iso){ return dateWords(String(iso||"")) || String(iso||""); }
/* The title, the line under it, and the acts, for whichever state the request is in. */
function joinParts(){
  if(joinMode==="confirm" && joinOffer && joinOffer.email) return joinConfirmParts(joinOffer);
  /* An order asks by itself and is taken back by an administrator, so nothing here cancels it. */
  const order=teamOrder();
  if(order) return {title:orderJoinTitle(order), line:orderJoinNote(order), body:"", acts:[["load",t("Load another catalog file")]]};
  const j=joinNow&&joinNow.join, s=joinNow&&joinNow.sealed, who=accountName()||agentName()||t("this desk");
  const meta=j?'<div class="e-join-meta">'+esc(t("{NAME}, asked {WHEN}").split("{NAME}").join(j.name||who)
    .split("{WHEN}").join(dateWords(j.asked||Date.now(),{time:true})))+'</div>':'';
  /* An invitation waits under its lead's name until the lead lets the desk in. */
  if(j && j.invite && j.state==="waiting"){
    const lead=String(j.invite.lead||"").trim()||t("the team leader");
    const joiningTitle=teamFill(t("Joining {TEAM}"),"",j.invite.lead) || t("Joining the team");
    /* Cause, status and way forward, joined: the copywriter's words. */
    if(j.left===true){
      const cause=t("This desk has left the team and keeps nothing the invitation gave it.");
      const status=(j.withdrawing===true && j.readonly===true)
        ? t("Its request is withdrawn once the team's licence is renewed. Until then the team leader may still see it.")
        : j.withdrawing===true
        ? t("Its request is being withdrawn. The team leader may still see it for a short time.")
        : j.unkept===true /* plant:e5-unkept */
        ? t("Its request could not be withdrawn. The team leader may still see it until it expires.")
        : t("Its request is withdrawn, and the team leader no longer sees it.");
      const forward=t("To join, a new invitation from the team leader is needed.");
      return {title:joiningTitle,
        line:cause+" "+status+" "+forward,
        body:meta, acts:[["load",t("Load another catalog file")]]};
    }
    /* A request at a team's door, while it is taken back, is titled by that act: the copywriter's words. */
    let backTitle=joiningTitle;
    if(j.invite.door===true) backTitle=t("Withdrawing the request to join"); /* plant:door-withdraw-title */
    /* The copywriter's words. */
    if(j.withdrawing===true && j.readonly===true) return {title:backTitle,
      line:t("The request is withdrawn once the team's licence is renewed. Until then the team leader may still see it."),
      body:meta, acts:[]}; /* plant:c5-card-held */
    /* Until the relay has taken the withdrawal the lead may still see the request, so the card says so, with nothing to press. The copywriter's words. */
    if(j.withdrawing===true) return {title:backTitle,
      line:t("Withdrawing the request. The team leader may still see it for a short time."),
      body:meta, acts:[]}; /* plant:g2-card */
    /* The catalogs are said to be open only once the shell has opened the team's here; until then the line says what it
       waits for, the copywriter's words. */
    /* A door full for the moment: the desk asks again by itself and joins once there is room, with nothing to press but Cancel.
       Words: a placeholder for the copywriter. */
    if(j.invite.door===true && j.full===true) return {title:joiningTitle, /* plant:door-full-card */
      line:t("The team cannot take more requests now. This computer will ask again."),
      body:meta, acts:[["cancel",t("Cancel the request")]]};
    let relayWait=t("The team's catalog is ready to use. What this computer sends to the team leader waits here until the leader's Studio is next open.");
    if(j.invite.open!==true) relayWait=t("Waiting for the team leader to accept this desk. The team's catalog then opens automatically."); /* plant:wait-not-open */
    if(j.invite.open!==true && keepsOwnCatalog()) relayWait=t("Waiting for the team leader to accept this desk. Etiuda Desk will then ask whether to load the team's catalog.");
    return {title:joiningTitle,
      line:j.invite.relay?relayWait
        :t("Waiting for the team leader to accept this desk."),
      body:meta, acts:[["cancel",t("Cancel the request")]]};
  }
  /* A request at the team's standing door the relay or the lead turned away, or the relay refused as removed: the desk cannot tell
     which, nor why. Cancel the request clears it. */
  if(j && j.invite && j.invite.relay && j.invite.door===true && (j.state==="turned" || j.state==="removed")) return {title:t("Join a team"),
    line:t("The team did not admit this computer. Its team leader can send an invitation instead."),
    body:"",
    acts:[["cancel",t("Cancel the request")],["load",t("Load another catalog file")]]};
  if(j && j.state==="refused") return {title:t("Request declined by the team leader"), line:t("To join, a new invitation from the team leader is needed."), body:meta, acts:[["cancel",t("Cancel the request")],["load",t("Load another catalog file")]]}; /* plant:refused-card */
  if(j) return {title:t("Join a team"),
    line:t("Waiting for the team leader to accept this desk."), body:meta,
    acts:[["cancel",t("Cancel the request")]]};
  const acts=[["load",t("Load another catalog file")]];
  /* A team whose roster no longer lists this desk says so in place of the ask a desk never on it gets. */
  const gone=s?((joinNow&&joinNow.leads)||[]).filter(x=>x.team===s.team && x.removed)[0]:null;
  if(gone){
    const goneName=teamNameOf(gone); /* plant:gone-team-name */
    const title=teamFill(t("{TEAM} no longer includes this desk"),goneName,gone.lead) || t("The team no longer includes this desk");
    let hushLine=false;
    hushLine=gone.relayRemoved===true; /* plant:h35-hush-card */
    /* The copywriter's words. */
    if(hushLine) return {title:title,
      line:t("This desk is no longer a member of the team. Ask the team leader to admit it again."),
      body:"", acts:acts};
    const again=keepsOwnCatalog() ? t("The team's catalog is listed in the Library once the team leader accepts this desk again.")
      : t("The catalog opens automatically once the team leader accepts this desk again.");
    return {title:title, line:again, body:"", acts:acts};
  }
  /* A sealed catalog this desk holds no key for is joined through the team's lead: an invitation to the person's address, never a request of the desk's own. */
  const line=keepsOwnCatalog() ? t("This catalog belongs to a team. Once this desk joins at the team leader's invitation, Etiuda Desk asks whether to load it.")
    : t("This catalog belongs to a team. It opens here automatically once this desk joins at the team leader's invitation.");
  return {title:t("{FILE} is sealed for its team").split("{FILE}").join(s?s.file:""),
    line:line, body:"", acts:acts};
}
function joinAct(act){
  const email=joinMode==="confirm" && !!(joinOffer&&joinOffer.email);
  /* An invitation to the account's address: Join makes the sign-in's own Join. */
  if(email && (act==="back" || act==="invite")){
    const o=joinOffer;
    dropInvite(); repaintJoin();
    if(act==="back"){ if(typeof o.onCancel==="function") o.onCancel(); return Promise.resolve(null); }
    return Promise.resolve(typeof o.onJoin==="function" ? o.onJoin(o.n) : null);
  }
  if(act==="back") return Promise.resolve(clearJoinAsk());
  if(act==="invite" || act==="invite-leave") return Promise.resolve(null);
  if(act==="cancel") return joinAsk("cancel");
  if(act==="load") return Promise.resolve(hooks.importCatalogHere());
  return Promise.resolve(null);
}
/* The empty desk's block, or "" where there is nothing sealed to say. */
function teamJoinEmptyHtml(){
  if(!teamJoinShown()) return "";
  const p=joinParts();
  if(p.confirm) return '<div class="empty empty-desk e-join"><div class="jx jx-panel" role="group" aria-labelledby="ejPanelTitle">'+joinConfirmHtml(p,"ejPanelTitle",true)+'</div></div>';
  return '<div class="empty e-join"><div class="e-join-t">'+ICON_LOCK+esc(p.title)+'</div>'
    +'<p>'+esc(p.line)+'</p>'+p.body
    +'<div class="e-join-acts">'+p.acts.map(a=>'<button type="button" class="btn'+(a[3]?' '+a[3]:'')+'" data-join="'+a[0]+'"'+(a[2]?' disabled':'')+'>'
      +esc(a[1])+'</button>').join("")
    +'</div></div>';
}
function wireTeamJoinEmpty(root){
  if(!root) return;
  root.querySelectorAll("[data-join]").forEach(el=>{
    if(el.getAttribute && el.getAttribute("data-join")) el.onclick=()=>joinAct(el.getAttribute("data-join"));
  });
  wireJoinMore(root);
  const panel=typeof root.querySelector==="function" ? root.querySelector(".jx-panel") : null;
  if(panel && typeof panel.addEventListener==="function") panel.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); joinAct("back");
  });
}
/* THE BUBBLE, where a catalog is already open: hung from the catalog's name as the offer is, one at a time, and back
   only when the answer it was hidden on changes. Shared with the Library's Private switch. */
const bubbleClosers=new Map();
function closeTeamBubble(id){ const fn=bubbleClosers.get(id); if(fn) fn(); }
function openTeamBubble(opts){
  if(typeof document==="undefined" || typeof document.createElement!=="function" || !document.body || typeof document.body.appendChild!=="function") return null;
  const wrap=document.createElement("div");
  if(!wrap || typeof wrap.setAttribute!=="function" || typeof wrap.addEventListener!=="function" || typeof wrap.querySelector!=="function") return null;
  const id=String(opts.id||"");
  if(id) closeTeamBubble(id);
  wrap.className="bub bub-ask e-offer e-join-bub"+(opts.cls?" "+opts.cls:"");
  if(id) wrap.id=id;
  wrap.setAttribute("role",opts.role||"dialog");
  if(opts.labelId) wrap.setAttribute("aria-labelledby",opts.labelId);
  wrap.innerHTML=opts.html||"";
  cutLeaves();
  document.body.appendChild(wrap);
  const originRect=()=>{
    const o=typeof opts.origin==="function"?opts.origin():document.getElementById("catNow");
    const r=o && typeof o.getBoundingClientRect==="function" ? o.getBoundingClientRect() : null;
    return (r && (r.width || r.height)) ? {top:r.top,left:r.left,width:r.width,height:r.height} : null;
  };
  const place=()=>{
    const r=originRect();
    placeBubble(wrap, r || {top:0,left:innerWidth-24,width:0,height:40}, {width:opts.width||340, prefer:opts.prefer||"below"});
  };
  place();
  const dropHang=(opts.hang && wrap.isConnected && typeof opts.origin==="function")
    ? hangBubble(wrap, ()=>{ const r=originRect(); return r ? opts.origin() : null; }, {width:opts.width||340, prefer:opts.prefer||"below", leave:typeof opts.leave==="function" ? opts.leave : ()=>close()})
    : null;
  if(typeof addEventListener==="function") addEventListener("resize",place);
  let closed=false;
  const onOutside=e=>{
    if(wrap.contains && wrap.contains(e.target)) return;
    close();
  };
  const close=()=>{
    if(closed) return;
    closed=true;
    if(typeof document.removeEventListener==="function") document.removeEventListener("pointerdown",onOutside,true);
    if(dropHang) dropHang();
    if(typeof removeEventListener==="function") removeEventListener("resize",place);
    dismissNode(wrap);
    if(id && bubbleClosers.get(id)===close) bubbleClosers.delete(id);
    if(typeof opts.onClose==="function") opts.onClose();
  };
  if(id) bubbleClosers.set(id,close);
  if(opts.dismissOnOutside){
    queueMicrotask(()=>{
      if(!closed && typeof document!=="undefined" && typeof document.addEventListener==="function"){
        document.addEventListener("pointerdown",onOutside,true);
      }
    });
  }
  wrap.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation();
    if(typeof opts.onEscape==="function") opts.onEscape(close);
    else close();
  });
  return {wrap, close, place};
}
let joinBubbleClose=null;
function closeJoinBubble(){ if(joinBubbleClose) joinBubbleClose(); }
/* Where an invitation's confirm hangs: the Join that was pressed, or the same Join drawn again since, else the account button. Null
   where no confirm is held. */
function inviteConfirmFrom(){
  const o=joinMode==="confirm" && joinOffer && joinOffer.email ? joinOffer : null;
  if(!o || typeof document==="undefined") return null;
  const seen=el=>!!el && el.isConnected && typeof el.getClientRects==="function" && el.getClientRects().length>0;
  return ()=>{
    if(seen(o.origin)) return o.origin;
    const again=o.fromSel && typeof document.querySelectorAll==="function" ? Array.from(document.querySelectorAll(o.fromSel)).filter(seen)[0] : null;
    return again || document.getElementById("signinBtn");
  };
}
/* THE CONFIRM FOR AN INVITATION TO THE ACCOUNT'S ADDRESS: its row's Join opens it, and its own Join calls `x.onJoin(x.n)`.
   x: {n, lead, name, team (the id, or ""), until (as the row says it), leaves, origin, fromSel, onJoin, onCancel}. */
function openInviteConfirm(x){
  if(!x || !Number.isInteger(x.n) || typeof x.onJoin!=="function") return false;
  joinOffer={email:true, n:x.n, lead:String(x.lead||""), name:String(x.name||""), team:SEALED_ID_RE.test(String(x.team||"")) ? String(x.team) : "",
    until:String(x.until||""), offered:x.offered===true, passed:x.offered===true && x.passed===true, leaves:x.leaves||null, origin:x.origin||null, fromSel:String(x.fromSel||""), onJoin:x.onJoin, onCancel:x.onCancel};
  joinShut="";
  joinMode="confirm"; /* plant:email-confirm-first */
  paintJoin();
  return true;
}
function openJoinBubble(){
  closeJoinBubble();
  const offer=document.getElementById("eCatalogOffer");
  if(offer) dismissNode(offer);
  const p=joinParts();
  /* The confirm, whose Cancel is the way out, draws no Hide (joinConfirmHtml); every other card has one. */
  const from=inviteConfirmFrom();
  const b=openTeamBubble({
    id:"eTeamJoin",
    labelId:"ejTitle",
    cls:p.confirm?"jx":"",
    origin:from||undefined, hang:!!from,
    html:p.confirm ? joinConfirmHtml(p,"ejTitle") : '<h3 id="ejTitle">'+esc(p.title)+'</h3><p class="ec-sub">'+esc(p.line)+'</p>'+p.body
      +'<div class="tour-actions"><button type="button" class="btn" data-join="hide">'+esc(t("Hide"))+'</button>'
      +p.acts.map((a,i)=>'<button type="button" class="btn'+(a[3]?' '+a[3]:i?'':' primary')+'" data-join="'+a[0]+'"'+(a[2]?' disabled':'')+'>'
        +esc(a[1])+'</button>').join("")
      +'</div>',
    onClose:()=>{ if(joinBubbleClose===close) joinBubbleClose=null; },
    onEscape:()=>escape(),
    leave:()=>escape() /* plant:join-leave-cancels */
  });
  /* Escape is Cancel where Cancel is the way out. */
  const escape=()=>{
    if(!p.acts.some(a=>a[0]==="back")) return hide();
    joinShut=JSON.stringify(joinNow);
    close(); joinAct("back"); /* plant:escape-cancels */
    if(joinMode!==""){ dropInvite(); joinPainted(); }
  };
  if(!b) return;
  const wrap=b.wrap, close=b.close;
  joinBubbleClose=close;
  wireJoinMore(wrap,b.place);
  const head=p.confirm && typeof wrap.querySelector==="function" ? wrap.querySelector("#ejTitle") : null;
  if(head && typeof head.focus==="function") try{ head.focus({preventScroll:true}); }catch(e){}
  const hide=()=>{
    joinShut=JSON.stringify(joinNow); dropInvite(); close(); joinPainted();
  };
  wrap.querySelectorAll("[data-join]").forEach(el=>{
    const act=el.getAttribute("data-join");
    el.onclick=()=>{ if(act==="hide") return hide(); close(); joinAct(act); };
  });
}
/* Leaves a team, from Settings: the shell forgets its lead and every key kept under it, and
   remembers when it left, so a later invitation asks rather than refuses; the catalog in use stays. `then()` runs once the
   shell has answered. */
/* Answers with the shell's own reply, whose `refused` the page's state does not keep; null where the leave was never answered. */
function forgetTeamLead(team,then){
  let raw=null;
  return joinAsk("leave",team,"",v=>{ raw=v; }).then(()=>{ teamContent(); if(typeof then==="function") then(); return raw; });
}
function teamShareState(){
  return (joinNow && joinNow.share) ? joinNow.share : null;
}
function shareToTeammate(recipientId, cardJson, note){
  if(!eHasJoin()) return Promise.resolve({ok:false, reason:"not-on-team"});
  try{ return Promise.resolve(eHost().teamJoin("share-to", String(recipientId||""), String(cardJson||""), String(note||""))).catch(()=>({ok:false, reason:"failed"})); }
  catch(e){ return Promise.resolve({ok:false, reason:"failed"}); }
}
function shareInboxList(){
  if(!eHasJoin()) return Promise.resolve({ok:true, items:[]});
  try{ return Promise.resolve(eHost().teamJoin("share-inbox")).catch(()=>({ok:false, items:[]})); }
  catch(e){ return Promise.resolve({ok:false, items:[]}); }
}
function shareKeepCard(openedJson, catalogId){
  if(!eHasJoin()) return Promise.resolve({ok:false, reason:"not-on-team"});
  try{ return Promise.resolve(eHost().teamJoin("share-keep", String(openedJson||""), String(catalogId||""))).catch(()=>({ok:false, reason:"failed"})); }
  catch(e){ return Promise.resolve({ok:false, reason:"failed"}); }
}
function shareKeptNote(senderId, cardId){
  if(!eHasJoin()) return Promise.resolve({ok:false});
  try{ return Promise.resolve(eHost().teamJoin("share-kept", String(senderId||""), String(cardId||""))).catch(()=>({ok:false})); }
  catch(e){ return Promise.resolve({ok:false}); }
}
function shareDropItem(blobId){
  if(!eHasJoin()) return Promise.resolve({ok:false});
  try{ return Promise.resolve(eHost().teamJoin("share-drop", String(blobId||""))).catch(()=>({ok:false})); }
  catch(e){ return Promise.resolve({ok:false}); }
}

export { leavesSaid, ownLeavesSaid, teamOrder, orderRowName, orderJoinTitle, onHeldOff, heldOffTeam, keepsOwnCatalog, onTeamComes, syncOrderKnown, orderJoinNote, orderLeavingNote, onTeamArrived, teamArrivedTold, openInviteConfirm, lapseNote, moveHeldNote, keptApartNotes, relayElsewhereNote, wireTeamJoin, teamJoinShown, joinStands, onJoinPainted, teamJoinEmptyHtml, wireTeamJoinEmpty, closeJoinBubble, teamLeads, teamsUnheard, teamNameOf, teamTitle, teamDefaultName, teamSaid, isDefaultName, leadFull, teamFill, teamPolicySaid, relayDesk, leadsNow, leadKeyText, forgetTeamLead, paintJoin, teamCanJoin, inviteHeld, noteCatalogCopy, joinTook, teamContent, teamContentNow, markCatalogPrivate, tellLibrary, onContentChanged, openTeamBubble, closeTeamBubble, teamShareState, shareToTeammate, shareInboxList, shareKeepCard, shareKeptNote, shareDropItem };
