/* THE PERSON'S OWN SIGN-IN ON THE PAGE (board 980): what the shell says of it, the door in the header and the words of each
   moment. The shell holds the tokens, the browser, the service and seat.json; the page is told the providers offered, who is
   signed in by provider and how the seat stands, and shows nothing where no provider is offered, so a desk
   with no registration configured looks as it did. Settings' Account draws the same view with signinParts. */
import { $ as $dom } from "./dom.js";
/* The page draws only where there is a document: headless, every handle is none and the paint passes by. */
const $=s=>typeof document==="undefined" ? null : $dom(s);
import { eHost } from "./host.js";
import { esc } from "./esc.js";
import { t, uiLang, dateWords, hugDottedGround, counted } from "./ui-lang.js";
import { agentName, accountName, accountAddress } from "./agent.js";
import { teamLeads, teamNameOf, teamDefaultName, teamSaid, isDefaultName, openTeamBubble, closeTeamBubble, openInviteConfirm, leavesSaid, ownLeavesSaid, keepsOwnCatalog } from "./team-join.js";
import { hooks } from "./hooks.js";
import { catalogLoaded } from "./catalog-boot.js";
import { hangBubble } from "./bubble.js";
import { dismissNode } from "./motion.js";
import { eDeskFlush } from "./storage.js";
import { deskOwnerKept, deskOwnerTake, deskOwnerOther } from "./desk-owner.js";
import { scCaptureId, scRepaint, scStopCapture } from "./shortcuts-list.js";

/* "lab" is offered only by the sign-in lab (shell/main.js signinLabRead), never by a desk installed or packaged. */
const SIGNIN_NAMES={microsoft:"Microsoft", google:"Google", lab:"Lab"};
/* The shell's answer as the page keeps it; every field checked, so a missing host reads as nothing offered. */
/* What the service said the account pays and what it holds (board 1020), as the shell's view hands it: the provider, whether it gave a portal (never
   its address), and the newest held payment's kind, provider and day; null where neither. Settings draws them (settings.js buyPays, payHeldRow). */
function signinPayRead(b){
  if(!b || typeof b!=="object") return null;
  const prov=p=>p==="stripe" || p==="paddle";
  const p=b.pays && typeof b.pays==="object" && prov(b.pays.provider)
    ? Object.assign({provider:b.pays.provider, portal:b.pays.portal===true}, b.pays.previousOwner===true && Number.isSafeInteger(b.pays.until) && b.pays.until>0 ? Object.assign({previousOwner:true, until:b.pays.until}, signinDayRead(b.pays.paidDay)) : {}) : null;
  const h=b.held && typeof b.held==="object" && prov(b.held.provider) && Number.isSafeInteger(b.held.at) && b.held.at>0
    && (b.held.kind==="already-pays" || b.held.kind==="managed" || b.held.kind==="review" || b.held.kind==="pending") ? {kind:b.held.kind, provider:b.held.provider, at:b.held.at} : null;
  return p || h ? Object.assign({}, p ? {pays:p} : {}, h ? {held:h} : {}) : null;
}
function signinRead(v){
  const o=v && typeof v==="object" ? v : {};
  const known=id=>Object.prototype.hasOwnProperty.call(SIGNIN_NAMES, id);
  const signedIn=known(o.signedIn) ? o.signedIn : "";
  return {
    offered: Array.isArray(o.offered) ? o.offered.filter(known) : [],
    signedIn: signedIn,
    seat: o.seat==="held" || o.seat==="lapsed" || o.seat==="none" ? o.seat : "",
    /* The account as the shell tells people apart (shell/main.js storeWho), a hash of provider and subject; "" where none is given. */
    who: signedIn && typeof o.who==="string" && /^[0-9a-f]{32}$/.test(o.who) ? o.who : "",
    /* Retained for certificates from earlier services, but no longer read for behaviour. */
    deskOnly: !!signedIn && o.deskOnly===true,
    askLead: !!signedIn && o.askLead===true,
    trialUntil: !!signedIn && Number.isFinite(o.trialUntil) && o.trialUntil>0 ? o.trialUntil : 0,
    /* The leads an open join request waits on, as the service names them (the shell keeps plain names only); none where it names none. */
    asked: signedIn && Array.isArray(o.asked) ? o.asked.filter(n=>typeof n==="string" && n && n.length<=120).slice(0,8) : [], /* plant:read-asked */
    /* The invitations waiting for this account, by their place in the shell's list (board 1017), and the lead a Join waits on. */
    invited: signedIn ? signinInvitedRead(o.invited) : [], /* plant:read-invited */
    /* The teams this account leads that this desk may join, by place; `leaves` where that takes it off another. */
    own: signedIn ? signinOwnRead(o.own) : [],
    /* The teams this account left and may ask to join again, by place; `asked` while a request waits for the team's leader,
       `declined` where they refused the last. */
    again: signedIn ? signinInvitedRead(o.again).map(x=>({n:x.n, team:x.team, lead:x.lead, asked:o.again.some(a=>a && a.n===x.n && a.asked===true), declined:o.again.some(a=>a && a.n===x.n && a.declined===true)})) : [],
    joinWait: signedIn && typeof o.joinWait==="string" && o.joinWait.length<=120 ? o.joinWait : "",
    /* The service said this account's organisation holds its licence (a managed tenant), and why where it also owns one. */
    licenceManaged: o.licenceManaged===true,
    buy: signedIn ? signinPayRead(o.buy) : null, /* plant:read-buy */
    cause: o.licenceManaged===true && (o.cause==="own-licence" || o.cause==="assigned") ? o.cause : "",
    at: Number.isFinite(o.at) ? o.at : 0,
    reached: o.reached!==false,
    ask: o.ask===true,
    refused: typeof o.refused==="string" ? o.refused : "",
    busy: known(o.busy) ? o.busy : "",
    said: typeof o.said==="string" ? o.said : "",
    preview: o.preview===true && Array.isArray(o.offered) && o.offered.some(known),
    /* The provider's page of the sign-in that waits, only while one does. */
    link: known(o.busy) && typeof o.link==="string" && (/^https:\/\/\S+$/.test(o.link) || (o.busy==="lab" && /^http:\/\/127\.0\.0\.1:[0-9]+\/\S*$/.test(o.link))) ? o.link : "",
    keeps: o.keeps!==false,
    /* Linux with no keyring (shell/main.js keyringAbsent): signed in all the same, nothing secret kept. */
    noKeyring: o.noKeyring===true,
    /* The account's picture as the shell keeps it, a data: address alone; "" where none, and the initial shows. */
    picture: signedIn && typeof o.picture==="string" && o.picture.length<=600000 && /^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+\/]+=*$/.test(o.picture) ? o.picture : "", /* plant:read-picture */
    /* The team's relay refused this desk's seat (a licence that follows Entra): "removed" or "renew". */
    relaySeat: signedIn && (o.relaySeat==="removed" || o.relaySeat==="renew") ? o.relaySeat : "",
    /* Signed out, with the service not yet told: the desk's place among the account's three is freed at the next contact. */
    outOwed: !signedIn && o.outOwed===true,
    outStale: !signedIn && o.outOwed===true && o.outStale===true,
    /* The doors the sign-in handed, offered while the desk keeps no team (the door-finding): each by its place, the relay's host
       and the lead's print, so two leads' doors of one team are told apart. */
    doors: signedIn && Array.isArray(o.doors) ? o.doors.filter(d=>d && Number.isInteger(d.n) && typeof d.host==="string" && d.host.length<=256
      && /^[0-9a-f]{16}$/.test(String(d.print))).slice(0,16).map(d=>({n:d.n, host:d.host, print:String(d.print),
      name:typeof d.name==="string" && d.name.length<=120 ? d.name : "", leadName:typeof d.leadName==="string" && d.leadName.length<=120 ? d.leadName : ""})) : [],
    /* Machine policy (decision 49), only where it sets anything: {on, shared, personal, provider, closed, contact}. */
    managed: signinManagedRead(o.managed),
    /* Whether the desk works, judged by the shell on its own clock: that clock, the held certificate's end, the last one's where it
       stopped (each a time in ms, 0 for none), and whether the system has a network. Kept as the shell judged them. deskDoorState reads them. */
    works: o.works===true, /* plant:read-works */
    now: signinTimeRead(o.now),
    until: signinTimeRead(o.until),
    stoppedAt: signinTimeRead(o.stoppedAt), /* plant:read-stopped */
    online: o.online!==false, /* plant:read-online */
    /* When the service first said none while a certificate ran, the seat and trials it last named, and whether this build can sign in
       at all; kept as the shell said them. deskDoorState reads them. */
    ended: signedIn ? signinTimeRead(o.ended) : 0, /* plant:read-ended */
    /* When this account's seat was taken back, the shell having set its certificate aside. */
    freed: signedIn ? signinTimeRead(o.freed) : 0, /* plant:read-freed */
    /* "signed-out" where the seat ended with the account's signing out everywhere, "removed" with its removal from the licence, not a
       lead's taking back; deskDoorLines reads it. */
    freedWhy: signedIn && (o.freedWhy==="signed-out" || o.freedWhy==="removed") ? o.freedWhy : "", /* plant:read-freed-why */
    /* The teams this account's seat left for its own licence, not yet dismissed: the team's id or "", and when. */
    left: signedIn && Array.isArray(o.left) ? o.left.filter(x=>x && signinTimeRead(x.at)).slice(0,5)
      .map(x=>Object.assign({team:/^t-[0-9a-f]{16}$/.test(String(x.team)) ? String(x.team) : "", at:x.at}, x.why==="no-seat" ? {why:"no-seat"} : {})) : [], /* plant:read-left */
    holding: signedIn ? signinHoldingRead(o.holding) : null,
    /* The account's computers as the service counted them beside the seat, {held, of}; null where it named none, and Account says the rule. */
    computers: signedIn && o.computers && Number.isSafeInteger(o.computers.held) && Number.isSafeInteger(o.computers.of) && o.computers.of>=1 && o.computers.of<=16
      && o.computers.held>=0 && o.computers.held<=o.computers.of ? {held:o.computers.held, of:o.computers.of} : null, /* plant:read-computers */
    trials: signedIn ? signinTrialsRead(o.trials) : null,
    registered: o.registered===true, /* plant:read-registered */
    others: o.others===true
  };
}
function signinInvitedRead(v){
  if(!Array.isArray(v)) return [];
  const name=s=>typeof s==="string" && s.length<=120 ? s : "";
  /* `leaves` {name, leader} where the Join moves the person off another team, either "" where it is not known. */
  const leaves=l=>l && typeof l==="object" ? {leaves:{name:name(l.name), leader:name(l.leader)}} : {};
  return v.filter(x=>x && Number.isInteger(x.n) && x.n>=0 && x.n<8).slice(0,8)
    .map(x=>Object.assign({n:x.n, lead:name(x.lead), team:name(x.team), id:/^t-[0-9a-f]{16}$/.test(String(x.id)) ? String(x.id) : "", until:signinTimeRead(x.until), confirm:x.confirm===true, offered:x.offered===true, passed:x.offered===true && x.passed===true, ended:x.offered===true && x.ended===true}, leaves(x.leaves))); /* plant:read-offered */
}
function signinOwnRead(v){
  return signinInvitedRead(v).map(x=>Object.assign({n:x.n, team:x.team}, x.leaves ? {leaves:x.leaves} : {}, v.some(o=>o && o.n===x.n && o.noteam===true) ? {noteam:true} : {}));
}
function signinTimeRead(v){ return Number.isSafeInteger(v) && v>0 && v<=8.64e15 ? v : 0; } /* plant:read-time */
/* The day a licence is paid to, as the service writes it beside the end: {paidDay}, or nothing. */
function signinDayRead(v){ return typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? {paidDay:v} : {}; }
/* THE DAY THE WORDS NAME: `paid`, the day `h` is paid to, at noon of this computer's calendar, or its end `end` where the service named no such day
   (a trial, a licence with no grace). `grace`: that day is over and the end still ahead, the one time the end itself is said (paidOverWords). */
function signinPaid(h, end, now){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(h && h.paidDay || ""));
  if(!m || !end) return {paid:end, grace:false};
  return {paid:new Date(+m[1], m[2]-1, +m[3], 12).getTime(), grace:now>=new Date(+m[1], m[2]-1, +m[3]+1).getTime() && now<end};
}
function paidOverWords(end, now){ return named(t("The paid time has ended. Without a renewal, Etiuda Desk works until {DATE}."),"{DATE}",doorDay(end, now)); }
const SIGNIN_HOLDING_ON=["trial", "studio-trial", "own", "team", "org"];
function signinHoldingRead(h){
  if(!h || typeof h!=="object" || SIGNIN_HOLDING_ON.indexOf(h.on)<0) return null; /* plant:read-holding */
  const out={on:h.on, ends:signinTimeRead(h.ends)};
  if(h.on==="team" && typeof h.lead==="string" && h.lead.length<=120 && h.lead.trim() && !/[<>]/.test(h.lead) && !/[\x00-\x1f\x7f-\x9f]/.test(h.lead)) out.lead=h.lead; /* plant:read-lead */
  return Object.assign(out, signinDayRead(h.paidDay));
}
function signinTrialsRead(v){
  if(!v || typeof v!=="object") return null;
  const out={};
  if(signinTimeRead(v.desk)) out.desk=v.desk;
  if(signinTimeRead(v.studio)) out.studio=v.studio;
  return out.desk || out.studio ? out : null;
}
function signinManagedRead(m){
  if(!m || typeof m!=="object") return null;
  return {on:m.on===true, shared:m.shared===true, personal:m.personal!==false,
    provider:m.provider==="microsoft" || m.provider==="google" ? m.provider : "", tenant:m.tenant===true, closed:m.closed===true,
    contact:typeof m.contact==="string" && m.contact.length<=200 ? m.contact : "", stranded:m.stranded===true, keeps:m.keeps!==false, waiting:m.waiting===true,
    why:m.why==="refused" || m.why==="there" ? m.why : ""};
}
/* A MANAGED COMPUTER (decision 49): nothing to buy, try or switch, and the account it has kept unless the computer is shared or the shell
   says it keeps none (an account that never held a seat here). */
function signinManaged(v){ return !!(v && v.managed && v.managed.on); }
function signinKeepsAccount(v){ return signinManaged(v) && !v.managed.shared && v.managed.keeps; } /* plant:keeps-account */
/* Where a provider is pinned or personal accounts are off, the line naming personal accounts would not hold. */
function signinCapHolds(v){ return !(v && v.managed && (v.managed.on || v.managed.provider || !v.managed.personal)); } /* plant:cap-holds */
/* The refusal of an account the organisation has not given access, and whom to ask: the policy's contact as written, or its IT;
   that the desk works on is said only where it holds a catalog to work with. */
function signinRefusedWords(v){
  const c=v && v.managed ? v.managed.contact : "";
  return [t("Your organisation has not given this account access to Etiuda."),
    (c ? named(t("To ask for access: {CONTACT}."),"{CONTACT}",c) : t("Its IT department can: asking them to assign the account is enough.")) /* plant:refused-contact */
      + (catalogLoaded() ? " "+t("Etiuda Desk keeps working with the catalog it has.") : "")]; /* plant:refused-catalog */
}
/* An account its organisation gives no Etiuda role (a managed installation, or the service's "no-role"): what to do, and whom to ask
   where SupportContact names someone, as the refusal above does. */
function signinNoRoleWords(v){
  const c=v && v.managed ? v.managed.contact : "";
  return [t("This account has no Etiuda role in its organisation, so it holds no seat."),
    c ? named(t("To ask for access: {CONTACT}."),"{CONTACT}",c) : t("Its IT department can assign one.")]; /* plant:no-role-contact */
}
/* A NON-PERSISTENT DESKTOP whose profile did not keep this desk's key (section 12): what happened and whom to ask, never a fault of
   the person's, and everything on the desk working as before. */
function signinStranded(v){ return !!(v && v.managed && v.managed.stranded); } /* plant:np-page */
function signinStrandedWords(v){
  const c=v && v.managed ? v.managed.contact : "";
  const offered=!!(v && (v.offered.length || v.signedIn)); /* plant:stranded-offered */
  return [t("This computer's profile did not keep this desk's key."),
    (c ? named(t("To ask for access: {CONTACT}."),"{CONTACT}",c) : t("The organisation's IT department can have the profile keep it."))
      + " " + (offered ? t("Only signing in waits.")
        : t("The rest of Etiuda Desk is available."))];
}
/* MACHINE POLICY HAS NOT ANSWERED (the shell's policyWaits): never said as a managed computer. A desk that works goes on; on any other
   signing in waits for it, said in its own words, and where Windows keeps the settings from this account, in the words for that. */
function signinUnread(v){ return !!(v && v.managed && v.managed.waiting); }
function signinWaiting(v){ return signinUnread(v) && !deskWorks(v); } /* plant:waiting-page */
function signinWaitingWords(v){ /* plant:waiting-words */
  const why=v && v.managed ? v.managed.why : "";
  return [t("Waiting for the organisation's settings"),
    why==="refused" ? t("Signing in is not possible yet: this Windows account is not allowed to read the organisation's settings for Etiuda. The computer's administrator can allow it.") /* plant:waiting-refused */
    : why==="there" ? t("The organisation's settings for Etiuda could not be read on this computer.")
    : t("Etiuda Desk could not yet read what the organisation's IT set for this computer, so signing in waits. It keeps trying automatically.")];
}
/* The reasons that sentence answers: a sign-in outside the pinned tenant always, and the organisation's refusals on a managed computer. */
function signinRefusedHere(reason, v){
  return reason==="signin-tenant" || (signinManaged(v) && (reason==="signin-notassigned" || reason==="signin-notallowed")); /* plant:refused-here */
}
let signinV=signinRead(null), signinHasView=false;
function signinHost(){
  const h=eHost();
  return h && typeof h.signinState==="function" ? h : null;
}
function signinNow(){
  const h=signinHost();
  if(!h) return signinRead(null);
  try{ signinV=signinRead(h.signinState()); signinHasView=true; }catch(e){ signinV=signinRead(null); signinHasView=false; }
  /* A painter's read can be the first to find the desk stopped: the door rises once that paint is done. */
  if(doorLand && signinHasView && !deskWorks() && !firstSigninStands()) queueMicrotask(raiseDoor); /* plant:door-any-reader */
  return signinV;
}
/* THE DESK'S ONE GATE ON THE PAGE: reads the shell view's works (shell/main.js signinWorksOf). No host answers false. */
function deskWorks(v){
  if(v===undefined){
    if(!signinHost()) return false; /* plant:desk-works-host */
    if(signinV.works!==true) return false; /* plant:desk-works */
    return true;
  }
  if(!v || typeof v!=="object" || v.works!==true) return false; /* plant:desk-works-arg */
  return true;
}
/* Whether the door exists: a provider offered, somebody signed in, or the wait for machine policy to say. */
function signinShown(v){ return !!(v && (v.offered.length || v.signedIn || signinWaiting(v) || signinStranded(v))); } /* plant:shown-waiting */
/* THE DOOR RULE: due whenever a view has been read and deskWorks() is false. No seen memory and no policy-pin exemption. */
function firstSigninDue(v){
  if(v===undefined){
    if(!signinHost()) return true; /* plant:door-due-browser */
    if(!signinHasView) return false; /* plant:door-due-read */
    if(!deskWorks()) return true; /* plant:door-due-works */
    return false;
  }
  if(!v || typeof v!=="object") return false;
  return !deskWorks(signinRead(v));
}
let firstSigninPending=false, firstSigninOpen=false, firstSigninWaits=[], doorLand=null;
function firstSigninStands(){ return !!(firstSigninPending || firstSigninOpen); }
/* Whether the door holds offers, intake and invitations: while the door stands, or once a view was read and deskWorks() is false. */
function doorHolds(){
  if(!signinHost()) return true; /* plant:door-holds-browser */
  if(firstSigninStands() || (signinHasView && !deskWorks())) return true; /* plant:door-holds */
  return false;
}
function onFirstSigninClosed(fn){
  if(typeof fn!=="function") return;
  if(!firstSigninStands()){ fn(); return; }
  firstSigninWaits.push(fn);
}
function whenDoorLowers(fn){
  if(typeof fn!=="function") return;
  if(!doorHolds()){ fn(); return; }
  if(firstSigninWaits.indexOf(fn)<0) firstSigninWaits.push(fn);
}
function tellFirstSigninClosed(){
  const w=firstSigninWaits; firstSigninWaits=[];
  w.forEach(fn=>fn());
  tabsRemovedSay();
}
function firstSigninOpenNow(){ return !!firstSigninOpen; }
function firstSigninMarkHtml(){
  const svg=typeof document!=="undefined" ? document.querySelector(".brand-tile svg") : null;
  if(!svg) return "";
  /* The header's mark under a mask id of its own. The header's id is read from its mask and never written here, so the
     page holds that id once (tests/mark-layout.mjs counts it), and a second mark can never answer for the first's mask. */
  const mask=svg.querySelector("mask"), was=mask ? mask.id : "", own=was+"-first-signin";
  const html=was ? svg.outerHTML.split('id="'+was+'"').join('id="'+own+'"').split("url(#"+was+")").join("url(#"+own+")") : svg.outerHTML;
  return '<div class="fs-mark" aria-hidden="true">'+html+'</div>';
}
/* Which control holds the focus inside the door, as a selector that finds it again after a repaint; "" where none does. */
function doorFocusKey(el){
  const a=typeof document!=="undefined" ? document.activeElement : null;
  if(!a || !el.contains(a)) return "";
  if(a.hasAttribute && a.hasAttribute("data-door-more")) return "[data-door-more]";
  if(a.dataset && a.dataset.eProvider) return '.sgn-p[data-e-provider="'+a.dataset.eProvider+'"]';
  if(a.dataset && a.dataset.signinAct) return '[data-signin-act="'+a.dataset.signinAct+'"]';
  return "*";
}
/* The door's first control: the first provider's button where the choice stands, else the first in its right column. */
function doorFocus(el, key){
  const pick=(key && key!=="*" ? el.querySelector(key) : null)
    || el.querySelector(".fs-right button:not(:disabled), .fs-right input") || el.querySelector("button:not(:disabled), input");
  if(pick) try{ pick.focus({preventScroll:true}); }catch(e){ pick.focus(); }
}
function paintFirstSignin(){
  if(!firstSigninOpen || typeof document==="undefined") return;
  const el=$("#firstSignin"); if(!el) return;
  if(!signinHost()){ el.innerHTML=doorBrowserHtml(); hugDottedGround(el); return; } /* plant:door-paint-browser */
  const was=doorFocusKey(el);
  /* Sign in again and Use another account draw the choice of accounts, as a first start does, with Cancel for the way back. */
  const v=signinChoosing && signinV.signedIn && !signinV.busy ? Object.assign({}, signinV, {signedIn:"", said:"", choosing:true}) : signinV; /* plant:door-choosing */
  const d=signinDoor(v);
  const ds=deskDoorState(v);
  const doorish=ds.state==="waiting"||ds.state==="trial-over-org"||ds.state==="trial-over"||ds.state==="stopped"||ds.state==="unchecked"||ds.state==="first"||ds.state==="first-offline";
  el.innerHTML=doorish || d ? firstSigninHtml(v, {forceFirst:!doorish && d.moment==="before", panel:true}) : firstSigninHtml(v, {doorKind:"no-signin"});
  if(was) doorFocus(el, was);
  hugDottedGround(el); /* plant:first-signin-dots */
}
function openFirstSignin(){
  firstSigninPending=false;
  firstSigninOpen=true;
  if(typeof document==="undefined") return;
  document.body.classList.add("e-first-signin");
  const el=$("#firstSignin");
  if(el){ el.hidden=false; el.setAttribute("aria-hidden","false"); }
  paintFirstSignin();
  const ask=doorAsk();
  if(!(ask && ask.contains(document.activeElement))) doorKeys();
  doorWatch();
}
/* A door that stood before the opening's end takes the keyboard once the page is on show: nothing hidden can hold it. */
function firstSigninKeys(){
  const a=document.activeElement;
  if(firstSigninOpen && (!a || a===document.body)) doorKeys();
}
function closeFirstSignin(){
  if(!firstSigninPending && !firstSigninOpen) return;
  firstSigninPending=false;
  firstSigninOpen=false;
  doorMoreOpen=false;
  doorCover(false);
  if(doorWatching){ doorWatching.disconnect(); doorWatching=null; }
  if(typeof document!=="undefined"){
    document.body.classList.remove("e-first-signin");
    const el=$("#firstSignin");
    if(el){ el.hidden=true; el.setAttribute("aria-hidden","true"); el.innerHTML=""; }
  }
  tellFirstSigninClosed();
}
function bootFirstSignin(land){
  /* Once the opening has landed a door rises at once: asked again then, `land` would wait out its own time limit. */
  const now=fn=>fn();
  doorLand=typeof land==="function" ? land : now;
  if(doorLand!==now) land(()=>{ doorLand=now; }); /* plant:door-at-once */
  if(!firstSigninPending && !firstSigninOpen && !firstSigninDue()) return;
  if(!firstSigninDue()){ if(firstSigninOpen) closeFirstSignin(); firstSigninPending=false; tellFirstSigninClosed(); return; }
  landDoor();
}
function landDoor(){
  firstSigninPending=true;
  doorLand(()=>{
    if(!firstSigninDue()){ closeFirstSignin(); return; }
    openFirstSignin();
  });
}
/* THE DOOR RISES OVER A RUNNING DESK that a view says has stopped, whoever read that view first. Not before bootFirstSignin has run,
   which lands the opening's door itself. True where this call raised it. */
function raiseDoor(){
  if(!doorLand || !signinHasView || deskWorks() || firstSigninStands()) return false;
  try{ eDeskFlush(); }catch(e){} /* plant:stop-flush */
  /* What the person has open and typed is in the shell's session before anyone else can sign in, to go aside with them. */
  try{ if(typeof hooks.saveSession==="function") hooks.saveSession(); }catch(e){}
  try{ const h=eHost(); if(h && typeof h.closePicker==="function") h.closePicker(); }catch(e){}
  if(signinOpen) closeSigninPanel(false);
  /* A shortcut being recorded would take the door's first key. */
  if(scCaptureId){ scStopCapture(); if(scRepaint) scRepaint(); } /* plant:door-stops-capture */
  doorCover(true); /* plant:door-cover */
  landDoor(); /* plant:stop-raise-door */
  return true;
}
/* WHAT STOOD OVER THE DESK WAITS UNDER THE DOOR AS IT WAS, an editor's typing and all, out of sight and of the keyboard's reach, and
   stands again once the door lowers. What opens on the door itself is left alone, and so are the shell's own questions: the network
   proxy's and the window's closing, which nobody can answer out of sight. */
const DOOR_LEAVES="header,#doorBand,#main,#toast,#eSay,#stx,#eProxyAsk,#eCloseAsk,#eRescue,#eTestBand,.e-launch-veil";
function doorCover(on){
  if(typeof document==="undefined" || typeof document.querySelectorAll!=="function") return;
  if(!on){ document.querySelectorAll(".e-under-door").forEach(el=>el.classList.remove("e-under-door")); return; }
  Array.prototype.forEach.call(document.body.children||[], el=>{ if(!el.hidden && !el.matches(DOOR_LEAVES)) el.classList.add("e-under-door"); });
  /* The window's closing question hides a standing Undo and shows it again on Cancel: under the door with the rest. */
  const undo=document.getElementById("eUndo");
  if(undo) undo.classList.add("e-under-door"); /* plant:door-undo-under */
}
/* THE QUESTIONS STANDING OVER THE DOOR: every bubble that is neither under it nor leaving, whoever opened it. The door's key lock lets
   one have its own keys (keydown.js). With `at`, the one holding that node; without, the last opened. Null where there is none. */
const DOOR_ASK="body > .bub:not(.e-under-door):not(.e-gone):not([hidden])";
function doorAsk(at){
  if(at!==undefined) return at && typeof at.closest==="function" ? at.closest(DOOR_ASK) : null;
  if(typeof document==="undefined" || typeof document.querySelectorAll!=="function") return null;
  const all=document.querySelectorAll(DOOR_ASK);
  return all.length ? all[all.length-1] : null;
}
/* The keyboard goes to a question standing over the door, else to the door. The rescue notice is an alert and asks for nothing. */
function doorKeys(){
  const ask=doorAsk(), el=$("#firstSignin");
  if(ask && ask.getAttribute("role")!=="alert"){ doorFocus(ask, "input, .btn.primary"); return; } /* plant:door-ask-first */
  if(el) doorFocus(el, "");
}
/* A question closing over the door gives the keyboard back, whatever closed it: its node leaves the page or goes inert with the focus. */
let doorWatching=null;
function doorWatch(){
  if(doorWatching || typeof MutationObserver!=="function") return;
  doorWatching=new MutationObserver(ms=>{
    if(!ms.some(m=>m.type==="attributes" ? m.target.inert : m.target===document.body && m.removedNodes.length>0)) return;
    const at=document.activeElement;
    if(!at || at===document.body || at.closest("[inert]")) doorKeys(); /* plant:door-keys-back */
  });
  doorWatching.observe(document.body,{childList:true, subtree:true, attributes:true, attributeFilter:["inert"]});
}
/* The trial the ask-your-lead panel names, from the certificate's end. */
function signinOwnTrialWords(v){
  return [t("This account's own trial is running."),
    named(t("Trial until {DATE}. A team leader can add this account at any time."), "{DATE}", dateWords(v.trialUntil))];
}
/* A day as the door's lines say one, against the desk's own clock `now` where it has one. */
function doorDay(at, now){ return dateWords(at, {now:now}); } /* plant:door-day-year */
function signinWhen(at){
  return at ? dateWords(at, {time:true}) : "";
}
function signinTeam(){
  const l=teamLeads().find(x=>!x.removed);
  return l ? {lead:String(l.lead||""), team:String(l.team||""), name:teamNameOf(l)} : null;
}
const named=(s,k,v)=>String(s).split(k).join(v);
/* The parts every form draws from: who (the initial, the account's own name in full where the sign-in brought one, else the name replies
   are signed with, the provider's name), the team. */
function signinParts(v){
  const prov=SIGNIN_NAMES[v.signedIn]||"", signed=String(agentName()||"").trim();
  const name=accountName() || signed; /* plant:account-name-heading */
  const team=signinTeam();
  return {
    initial: name ? name[0].toUpperCase() : "",
    picture: v.picture || "",
    name: name,
    sub: prov ? named(t("Signed in with {PROVIDER}"),"{PROVIDER}",prov)+(v.reached ? "" : " · "+t("service not reached just now")) : "",
    off: !v.reached,
    team: team,
    teamName: team ? (team.name || teamDefaultName(team.lead) || t("Team")) : "" /* plant:signin-team-name */ /* plant:signin-team-default */
  };
}
/* The two sentences a refusal or a quiet state is told in, [heading, line], by the shell's reason. */
/* The designer's words for an account removed from the licence, said at a sign-in and at a renewal alike. */
function signinRemovedWords(){
  return [t("This account was removed from this licence, so Etiuda Desk cannot be used with it."),
    t("The licence's owner or an administrator can add it again. Your work stays on this computer.")];
}
function signinSay(reason, v, p){
  const prov=SIGNIN_NAMES[v.busy||v.signedIn]||"";
  if(signinRefusedHere(reason, v)) return signinRefusedWords(v);
  if(reason==="nolicence" && signinManaged(v)) /* plant:no-role-managed */
    return signinNoRoleWords(v);
  switch(reason){
    /* The service refused the request's time: this computer's clock, not the network. */
    case "stale": /* plant:stale-say */
      return [t("This computer's clock is more than five minutes out, so the sign-in service did not take the request."), t("Nothing changed. Once the clock is right, try again.")];
    case "unreached": case "signin-unreached": case "signin-timeout": case "signin-browser":
      return [t("The sign-in service could not be reached."), t("Nothing changed: this computer is not signed in.")];
    /* Where Managed is not set, decision 20 (b)'s words serve an account not assigned as they serve the organisation's refusal. */
    case "signin-notassigned":
    case "signin-notallowed": /* plant:unmanaged-contact */
      { const c=v && v.managed ? v.managed.contact : "";
        return [t("This account's organisation has not allowed Etiuda at its sign-in provider."),
          c ? named(t("To ask for access: {CONTACT}. Another account can be used meanwhile."),"{CONTACT}",c)
            : t("Its IT department can allow it; another account can be used meanwhile.")]; }
    case "no-role":
      return signinNoRoleWords(v);
    case "seat-removed": /* plant:seat-removed-contact */
      { const c=v && v.managed ? v.managed.contact : "";
        return [t("Your organisation no longer gives this account access to Etiuda."),
          c ? named(t("This desk keeps its catalog and works with it as before, but new revisions from the team no longer reach it. To ask for access: {CONTACT}."),"{CONTACT}",c)
            : t("This desk keeps its catalog and works with it as before, but new revisions from the team no longer reach it. The organisation's IT department can give access again.")]; }
    case "seat-renew":
      return [t("This account's sign-in needs renewing."), t("This desk keeps its catalog and works with it as before. Signing in again, under Account, brings the team's new revisions back.")];
    case "replaced":
      return [t("Signed out by a newer sign-in"), t("This account signed in on another computer. Sign in again to use Etiuda Desk here.")];
    case "removed": /* plant:removed-say */
      return signinRemovedWords();
    case "trial-full": /* plant:trial-full-say */
      return signinTrialFullWords();
    case "waiting": case "full": /* plant:wait-say */
      return p && p.team && p.team.lead
        ? [named(t("{TEAM} has no free seat just now."),"{TEAM}",teamSaid(p.team.name, p.team.lead)), named(t("Signed in. This computer takes a seat automatically when one is free. Team leader: {LEAD}."),"{LEAD}",p.team.lead)]
        : [t("No seat is free on the organisation's licence just now."), t("Signed in. This computer takes a seat automatically when one is free.")];
    case "asklead":
      return [t("The organisation's Etiuda licence gives a seat to each person its team leaders add."),
        signinManaged(v) && keepsOwnCatalog() ? t("Signed in. No team has accepted this account yet. Once a team leader accepts it, Etiuda Desk asks whether to load the team's catalog.") :
        signinManaged(v) ? t("Signed in. No team has accepted this account yet. The catalog opens automatically once a team leader accepts it.") /* plant:asklead-line-managed */
          : t("The team leader invites this account by its email address. The invitation appears here.")];
    case "nolicence":
      return [t("No Etiuda licence has a seat for this account."), buyOffered() ? t("Signed in. A seat needs a team leader's invitation by email, or a purchase. Another account can be used instead.")
        : t("Signed in. A seat needs a team leader's invitation by email. Another account can be used instead.")];
    case "offline":
      return [t("The sign-in service cannot be reached just now."), named(t("Etiuda Desk keeps working with the catalog it has. Last checked {WHEN}."),"{WHEN}",signinWhen(v.at))];
    case "lapsed":
      return [t("This desk's seat is due for renewal."), t("It renews automatically when the sign-in service next answers.")];
    case "ask":
      return [t("This computer could not renew its sign-in by itself."), t("Signing in again renews it.")];
    case "signin-preview":
      return [t("Sign-in is not set up yet, so nothing was sent. This is a preview."), ""];
    case "door":
      return [t("This team is no longer offered here, or this computer is already in a team, so nothing was sent."), ""];
    case "keyring-team":
      return [t("A team key needs a keyring to be kept, and none is open on this computer."), t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, makes it available.")];
    case "signin-keyring":
      return [t("Signing in needs a keyring, and none is open on this computer."), t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, lets this computer sign in.")];
    case "signin-switch-out":
      return [t("The sign-in service could not be reached."), t("Signed out. Sign in once the service is available.")]; /* plant:switch-out-words */
    case "signin-switch-unmade":
      return [t("The sign-in service did not confirm the change of account."), ""];
    case "signin-other": /* plant:signin-other-words */
      { const c=v && v.managed ? v.managed.contact : "";
        return [t("This computer stays with the account it has."),
          c ? named(t("Your organisation manages the accounts on this computer, so another account cannot sign in here; nothing changed. To ask about it: {CONTACT}."),"{CONTACT}",c)
            : t("Your organisation manages the accounts on this computer, so another account cannot sign in here; nothing changed. The organisation's IT department decides which account is used here.")]; }
    default:
      return [t("The sign-in did not finish."), t("Nothing changed, and signing in can be tried again.")];
  }
}
/* No free seat: the service's wait, "waiting", or its refusal, "full"; either way the shell renews quietly until a seat frees. "trial-full"
   is the same wait for a person whose trial's seat the licence bought after it had no room for. */
function signinNoSeat(v){ return v.refused==="waiting" || v.refused==="full" || v.refused==="trial-full"; } /* plant:no-seat */
/* The wait that a trial's ended seat leaves where the licence bought after it has no free seat: heading and line, said by the door, Account and the left bubble. */
function signinTrialFullWords(){
  return [t("The trial this account had a seat on has ended, and the licence bought after it has no free seat for this account."),
    t("The licence's owner or an administrator can add seats or admit you again. Your work stays on this computer.")];
}
/* Refusals whose own heading names the reason a sign-in pressed while signed in failed for. */
const SIGNIN_REASON_SAID=["stale","no-role","signin-notallowed","unreached","signin-unreached","signin-timeout","signin-browser","signin-notassigned","signin-tenant","signin-switch-unmade"];
/* What a signed-in desk is told over its moment, or null: {kind, say, acts, providers}. "pressed", a sign-in the person pressed while
   signed in that failed, which leaves the desk signed in as it was; else a refusal the shell kept from a renewal or Check now. */
function signinTold(v){
  if(!v || !v.signedIn) return null;
  /* A sign-in refused as removed from the licence says the removal's words, the sign-in still offered for when the account is added again. */
  if(v.said==="removed") return {kind:"pressed", say:signinRemovedWords(), providers:true, acts:[]}; /* plant:told-removed */
  if(v.said==="signin-other") return {kind:"pressed", say:signinSay("signin-other", v), acts:[{act:"choose", label:t("Try again"), solid:true}]}; /* plant:told-other */
  if(FAIL_FIRST.indexOf(v.said)>=0) return {kind:"pressed", say:[t("The new sign-in did not finish."), named(t("This computer stays signed in with the account it had. {REASON}"),"{REASON}",
    SIGNIN_REASON_SAID.indexOf(v.said)>=0 ? signinSay(v.said, v)[0] : "").trim()],
    acts:[{act:"choose", label:ANOTHER_FOR.indexOf(v.said)>=0 && !signinRefusedHere(v.said, v) ? t("Use another account") : t("Try again"), solid:true}]}; /* plant:told-pressed */
  const r=v.refused;
  if(!r || r==="signin" || signinNoSeat(v)) return null; /* plant:told-renewal */
  if(r==="replaced") return null;
  if(r==="no-role") return {kind:"renewal", say:signinSay("no-role", v), acts:[]}; /* plant:told-no-role */
  if(r==="stale") return {kind:"renewal", say:[t("It renews by itself once this computer's clock is right; the clock is more than five minutes out."), ""], acts:[{act:"check", label:t("Check now")}]}; /* plant:told-stale */
  if(r==="signin-notassigned") return {kind:"renewal", say:signinSay("signin-notassigned", v), acts:[]}; /* plant:told-notassigned */
  return {kind:"renewal", say:[t("The sign-in service did not accept this account's sign-in."),
    t("Sign in again to resolve this.")], acts:[], providers:true};
}
const FAIL_FIRST=["removed","stale","unreached","signin-unreached","signin-timeout","signin-browser","signin-notallowed","no-role","token","signin","signin-refused","signin-token","signin-unbound","signin-state","signin-none","signin-preview","signin-keyring"];
/* Decision 49's own: an account not assigned, a sign-in outside the pinned tenant, and another account on a managed computer. */
FAIL_FIRST.push("signin-notassigned","signin-tenant","signin-other");
/* A switch whose held account was signed out at the service, the service then unreached for the new one, or whose switch signout was not confirmed (shell/main.js, the press). */
FAIL_FIRST.push("signin-switch-out","signin-switch-unmade"); /* plant:switch-unmade-first */
/* The refusals whose way on is another account, where the computer offers one. */
const ANOTHER_FOR=["signin-notallowed","signin-notassigned","removed"]; /* plant:removed-another */
/* THE DESK'S DOOR, judged through deskWorks() and the view fields B-2b keeps; every painter reads this one value.
   Two facts stay on their nearest fields until the service carries `asked`, marked below. */
function deskDoorState(v){
  if(!v || !Array.isArray(v.offered)) v=signinRead(v);
  const works=deskWorks(v);
  const seat=v.holding, seatOn=seat?seat.on:"";
  const deskEnd=(v.trials&&v.trials.desk)||(seatOn==="trial"&&seat&&seat.ends)||0;
  const studioEnd=(v.trials&&v.trials.studio)||0;
  /* A person has one trial: the answer names it by where it began, so either key is its end. */
  const trialEnd=deskEnd||studioEnd; /* plant:door-one-trial */
  const ends=seat&&seat.ends?seat.ends:0, paid=signinPaid(seat, ends, v.now||Date.now());
  const team=signinTeam();
  const asked=Array.isArray(v.asked) ? v.asked : [];
  const lead=(seat&&seat.lead)||(team&&team.lead)||(asked.length===1 ? asked[0] : ""); /* plant:door-asked-lead */
  const askedMany=!(seat&&seat.lead) && !(team&&team.lead) && asked.length>1 ? asked.join(", ") : ""; /* plant:door-asked-many */
  const waitingOnLead=!!(v.askLead || signinNoSeat(v) || v.joinWait); /* B-3a feeds this */ /* plant:door-waiting-noseat */
  const orgLicence=!!v.licenceManaged; /* B-3a feeds this */
  const trialOver=seatOn==="trial" || (!seatOn && trialEnd>0); /* plant:door-trial-over */
  /* The ask is read before a stop. A trial with no seat held is read before a stop; a trial seat that has stopped is the stop. */
  const trialOpen=trialOver && !(seatOn && v.stoppedAt>0); /* plant:door-trial-open */
  let day=0;
  if(seatOn==="trial" && deskEnd && v.now){
    const left=Math.round((deskEnd-v.now)/86400000);
    day=Math.max(1, Math.min(14, 14-left));
  }
  /* A certificate that ran out while the seat's own end is later was never checked again: nothing has ended. With no certificate, the
     service gave the seat up. */
  const unchecked=!works && v.signedIn && v.seat!=="none" && v.stoppedAt>0 && ends>v.stoppedAt && !(v.ended>0) && !signinNoSeat(v)
    && ["signin","no-role","signin-notassigned","removed","replaced"].indexOf(v.refused)<0;
  let state="none";
  if(works && v.ended>0) state="ended"; /* plant:door-state-ended */
  else if(!works && v.signedIn && v.freed>0 && v.refused!=="no-role") state="freed"; /* plant:door-state-freed */
  else if(!works && v.signedIn && v.refused==="replaced") state="replaced"; /* plant:door-state-replaced */
  else if(unchecked) state="unchecked";
  else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state="waiting"; /* plant:door-state-waiting */
  else if(!works && v.signedIn && trialOpen && orgLicence) state="trial-over-org";
  else if(!works && v.signedIn && trialOpen) state="trial-over";
  else if(!works && v.signedIn) state="stopped"; /* plant:door-state-stopped */
  else if(works && v.signedIn && seatOn) state="working";
  else if(!works && !v.signedIn && !v.busy && FAIL_FIRST.indexOf(v.said)<0 && v.offered.length && v.registered && !v.online && !signinWaiting(v) && !signinStranded(v)) state="first-offline"; /* plant:door-first-offline */
  else if(!works && !v.signedIn && !v.busy && FAIL_FIRST.indexOf(v.said)<0 && v.offered.length && v.registered && v.online && !signinWaiting(v) && !signinStranded(v)) state="first";
  return {state:state, at:v.at||0, lead:lead, deskEnd:deskEnd, studioEnd:studioEnd, trialEnd:trialEnd, ended:v.ended||0, until:v.until||0,
    stoppedAt:v.stoppedAt||0, why:seatOn, seatOn:seatOn, ends:ends, paid:paid.paid, grace:paid.grace, day:day, waitingOnLead:waitingOnLead, askedMany:askedMany, trialFull:v.refused==="trial-full", /* plant:door-state-trial-full */
    orgLicence:orgLicence, online:v.online!==false, now:v.now||0, out:state==="freed" && v.freedWhy==="signed-out", /* plant:door-state-out */
    removed:state==="freed" && v.freedWhy==="removed"}; /* plant:door-state-removed */
}
function deskWhySentence(on, lead){
  if(on==="trial" || on==="studio-trial") return t("its trial ended");
  if(on==="own") return t("the licence ended");
  if(on==="team") return lead ? named(t("the seat on the team {LEAD} leads ended"),"{LEAD}",lead) : t("the seat on the team ended");
  if(on==="org") return t("the organisation's licence no longer gives this account a seat");
  return "";
}
/* The short form of the seat the desk runs on, the Seat row's value and the panel's foot: whose licence, and its end. "" where no case of
   the family holds. A team's seat with the person's own licence kept aside is not told: the service sends nothing that says so. */
function deskSeatShort(ds){
  if(ds.state!=="working") return "";
  const day=at=>at?doorDay(at, ds.now):"";
  if(ds.seatOn==="trial") return named(t("Trial · until {DATE}"),"{DATE}",day(ds.deskEnd)); /* plant:seat-short-trial */
  if(ds.seatOn==="studio-trial") return named(t("Trial · until {DATE}"),"{DATE}",day(ds.studioEnd||ds.ends)); /* plant:seat-short-studio */
  if(ds.seatOn==="own" && (!ds.ends || ds.grace)) return t("Licence");
  if(ds.seatOn==="own") return named(t("Licence · paid until {ENDS}"),"{ENDS}",day(ds.paid)); /* plant:seat-short-own */
  if(ds.seatOn==="team" && ds.grace) return t("Team's licence");
  if(ds.seatOn==="team") return named(t("Team's licence · until {ENDS}"),"{ENDS}",day(ds.paid)); /* plant:seat-short-team */
  return "";
}
/* Heading and line for the state the door, the panel and the Seat row all read. */
function deskDoorLines(ds){
  const lead=ds.lead||"", n=String(ds.day||0), dayAt=(at)=>at?doorDay(at, ds.now):"";
  const trial=dayAt(ds.trialEnd);
  const ends=dayAt(ds.paid), ended=dayAt(ds.ended), until=dayAt(ds.until);
  const stopped=dayAt(ds.stoppedAt);
  const fill=(s, map)=>Object.keys(map).reduce((a,k)=>a.split(k).join(map[k]), s);
  if(ds.state==="first" || ds.state==="first-offline") return [t("Etiuda Desk starts with a sign-in."),
    t("Sign in with Microsoft or Google to use the team's seat, if this account is already accepted, or to start a 14-day trial. A team leader's invitation appears here.")];
  if(ds.state==="waiting" && ds.trialFull) return signinTrialFullWords(); /* plant:door-lines-trial-full */
  /* With no trial behind it, a request is said with no trial and no date. */
  if(ds.state==="waiting" && ds.askedMany) return [t("The requests to join are waiting."), /* plant:door-asked-head */
    fill(trial ? t("Trial ended on {DESK_END}. Catalogs open again once one of these team leaders accepts a request: {LEADS}.")
      : t("Catalogs open once one of these team leaders accepts a request: {LEADS}."), {"{LEADS}":ds.askedMany, "{DESK_END}":trial})];
  if(ds.state==="waiting") return [t("The request to join is waiting."),
    lead ? fill(trial ? t("Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request: {LEAD}.")
        : t("Catalogs open once the team leader accepts the request: {LEAD}."), {"{LEAD}":lead, "{DESK_END}":trial})
      : fill(trial ? t("Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request.")
        : t("Catalogs open once the team leader accepts the request."), {"{DESK_END}":trial})];
  if(ds.state==="trial-over-org") return ["",
    fill(t("The trial ended on {DESK_END}. This account's organisation has an Etiuda licence, so a team leader can add this account. Buying a licence also opens the catalogs."), {"{DESK_END}":trial})];
  if(ds.state==="trial-over") return ["", /* the line says it, once */
    fill(t("The trial ended on {DESK_END}. Buying a licence opens the catalogs again."), {"{DESK_END}":trial})];
  if(ds.state==="ended") return [fill(t("This account's seat ended on {ENDED}."), {"{ENDED}":ended}),
    fill(t("Etiuda Desk works on this computer until {DATE}, then stops. A purchase, or a team leader adding this account, restores the seat."), {"{DATE}":until})];
  /* Signed out everywhere: the designer's line, in place of the lead's. */
  if(ds.state==="freed" && ds.out) return [t("An administrator has signed this account out everywhere."), t("Sign in again to continue.")]; /* plant:door-lines-out */
  /* Removed from the licence: the renewal has stopped; a sign-in stays offered, refused with these words until the account is added again. */
  if(ds.state==="freed" && ds.removed) return signinRemovedWords(); /* plant:door-lines-removed */
  if(ds.state==="freed") return [t("This account's seat on the team has been taken back."), /* plant:door-lines-freed */
    t("Ask the team leader for a new invitation to this email address, then sign in again.")];
  if(ds.state==="replaced") return [t("Signed out by a newer sign-in"),
    t("This account signed in on another computer. Sign in again to use Etiuda Desk here.")];
  if(ds.state==="unchecked") return [fill(t("The sign-in has not been checked since {DATE}."),{"{DATE}":dayAt(ds.at||ds.stoppedAt)}),
    t("Connect to the internet, or sign in again.")];
  if(ds.state==="stopped") return [t("Etiuda Desk has stopped on this computer."),
    fill(t("Etiuda Desk stopped on {DATE}: {WHY}. Sign in with an account that has a seat, buy a licence, or ask a team leader to add this account."),
      {"{DATE}":stopped, "{WHY}":deskWhySentence(ds.why, lead)})];
  /* The family seats carry no heading: the Seat row's label and the panel's foot say it in the short form (deskSeatShort). */
  if(ds.state==="working" && ds.seatOn==="studio-trial"){
    return ["", t("This account's one trial covers both Etiuda Desk and Etiuda Studio.")];
  }
  if(ds.state==="working" && ds.grace) return [ds.seatOn==="org" ? t("This account has a seat on its organisation's licence.") : "", paidOverWords(ds.ends, ds.now)];
  if(ds.state==="working" && ds.seatOn==="own") return ["", ""]; // the dated short form alone says whose seat
  if(ds.state==="working" && ds.seatOn==="team"){
    const team=signinTeam(), teamName=team ? team.name : ""; /* plant:seat-team-name */
    return ["", teamName ? fill(t("A seat on the team {TEAM}; it renews by itself."), {"{TEAM}":teamName})
      : t("A seat on a team; it renews by itself.")];
  }
  if(ds.state==="working" && ds.seatOn==="org") return [t("This account has a seat on its organisation's licence."),
    fill(t("It renews by itself; the licence runs until {ENDS}."), {"{ENDS}":ends})];
  if(ds.state==="working" && ds.waitingOnLead && ds.askedMany) return ["",
    fill(t("Trial, day {N} of 14. Requests to join wait for one of these team leaders: {LEADS}."), {"{N}":n, "{LEADS}":ds.askedMany})];
  if(ds.state==="working" && ds.waitingOnLead) return ["",
    lead ? fill(t("Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}."), {"{N}":n, "{LEAD}":lead})
      : fill(t("Trial, day {N} of 14. The request to join waits for the team leader."), {"{N}":n})];
  if(ds.state==="working") return ["",
    fill(t("Trial, day {N} of 14"), {"{N}":n})];
  return ["", ""];
}
function doorBandState(v){
  const ds=deskDoorState(v);
  if(ds.state!=="ended") return {shown:false, dot:false, text:"", tip:""}; /* plant:door-band-ended */
  const ended=doorDay(ds.ended, ds.now), until=doorDay(ds.until, ds.now);
  return {shown:true, dot:true,
    text:named(named(t("Seat ended {ENDED} · Etiuda Desk stops {DATE}"),"{ENDED}",ended),"{DATE}",until),
    tip:named(t("This account's seat has ended; Etiuda Desk stops on {DATE}."),"{DATE}",until)};
}
/* CHECK NOW ANSWERS where it is pressed: its own label reads Checking while the shell asks and Checked for a moment after, so a press
   that finds nothing new still shows it was heard. The label alone changes; the act and the button stay. */
let signinCheckState="", signinCheckTimer=0;
const SIGNIN_CHECK_SHOWN_MS=700, SIGNIN_CHECKED_MS=4000;
function signinCheckWords(act, label){
  if(act==="out") return signinOutBusy ? t("Signing out…") : label;
  return act==="check" ? (signinCheckState==="busy" ? t("Checking…") : signinCheckState==="done" ? t("Checked") : label) : label;
}
function signinCheckSet(state){
  signinCheckState=state;
  if(signinOpen) paintSigninPanel();
  signinTell();
}
function signinCheckPress(){
  if(signinCheckState==="busy") return;
  clearTimeout(signinCheckTimer);
  signinCheckSet("busy"); /* plant:check-busy */
  const began=Date.now();
  signinCall("signinCheck").then(v=>{
    setTimeout(()=>{
      if(v) signinChanged(v, false);
      signinCheckSet(signinV.reached ? "done" : ""); /* plant:check-done */
      signinCheckTimer=setTimeout(()=>signinCheckSet(""), SIGNIN_CHECKED_MS);
    }, Math.max(0, SIGNIN_CHECK_SHOWN_MS-(Date.now()-began)));
  });
}
/* `glyph` is drawn before the words; `quiet` draws the press with no edge and no fill. */
function doorPress(label, solid, act, glyph, quiet){
  const buy=act==="buy"?' data-e-open="buy"':'';
  return '<button type="button" class="btn'+(solid?" primary":"")+(quiet?" door-q":"")+'" data-signin-act="'+esc(act)+'"'+buy+'>'+(glyph||"")+esc(signinCheckWords(act, label))+'</button>';
}
/* The account's lesser acts, in the same row as the rest. */
function doorTextPress(label, act, quiet){
  return '<button type="button" class="btn door-text'+(quiet?" door-q":"")+'" data-signin-act="'+esc(act)+'">'+esc(signinCheckWords(act, label))+'</button>';
}
const DOOR_GLYPH='<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
const DOOR_AGAIN_GLYPH=DOOR_GLYPH+'<path d="M10.5 6.5h-4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/><path class="tt-a" stroke-width="2.1" d="M14.5 4.5h6v6M20.5 4.5l-8 8"/></svg>';
const DOOR_COPY_GLYPH=DOOR_GLYPH+'<path class="tt-a" stroke-width="2.1" d="M8.5 8.15v-1.65a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-1.65"/><rect x="4.5" y="8.5" width="12" height="12" rx="2"/></svg>';
function doorScreen(leftBody, rightInner, foot){
  return '<div class="fs-grid"><div class="fs-left"><div class="fs-left-in"><div class="fs-body">'
    +firstSigninMarkHtml()+leftBody+'</div>'+(foot||"")+'</div></div>'
    +'<div class="fs-right"><div class="fs-right-in">'+rightInner+'</div></div></div>';
}
/* A plain browser build has no desk: the door says so, with the way out held inert (there is no host to save through). */
function doorBrowserHtml(){
  return doorScreen('<h1 id="fsHeading">'+esc(t("Etiuda Desk works on the computer, as a desktop app."))+'</h1><p class="fs-lede">'+esc(t("In a browser, no catalog opens."))+'</p>',
    '<div class="door-out"><button type="button" class="btn" data-door-save disabled>'+esc(t("Save your own work as files…"))+'</button></div>', "");
}
function doorBare(heading, line){
  return doorScreen('<h1 id="fsHeading">'+esc(heading)+'</h1><p class="fs-lede">'+esc(line)+'</p>', "", "");
}
/* THE DOOR'S LEFT COLUMN: the heading and one line in ink. At a first sign-in the rule follows, then the press that opens what
   signing in does in place (doorMoreOpen, kept across repaints); a later run says its moment in the line and has neither. */
let doorMoreOpen=false;
const DOOR_COMPUTERS_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="5" width="12" height="8.5" rx="1.2"/><path d="M6 17h5M8.5 13.5V17"/><rect class="tt-a" stroke-width="2.1" x="16.5" y="8" width="5" height="10" rx="1"/></svg>';
const DOOR_MORE_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 10l5 5 5-5"/></svg>';
const DOOR_LESS_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 14l5-5 5 5"/></svg>';
/* A managed computer has no trial, no owner and no invitation with one Join, so its list says what holds there. */
function doorPoints(v){
  if(signinManaged(v)) return [t("The sign-in is checked at etiuda.dev."),
    t("The organisation's Etiuda administrator and the leader of a team you join or ask to join see your name, work address and picture. Other team leaders and people on your team see the name only. Without a role or team, all three are deleted 30 days after the last sign-in."),
    t("The organisation holds the licence. Its IT department gives access by assigning an Etiuda role.")];
  return [t("The sign-in is checked at etiuda.dev."),
    t("The licence's owner and administrators, and the leader of a team this account joins or asks to join, see its name, email address and picture. Other team leaders and people on the same team see the name only."),
    t("If the account has no licence, signing in starts a 14-day trial."),
    keepsOwnCatalog() ? t("A team leader's invitation appears here. If the account is already on a team, Etiuda Desk asks whether to load its catalog.")
      : t("A team leader's invitation appears here. If the account is already on a team, its catalog opens automatically.")];
}
function doorMoreLabel(open){ return esc(open ? t("Show less") : t("What signing in does"))+(open ? DOOR_LESS_GLYPH : DOOR_MORE_GLYPH); }
function doorLeftFirst(v){
  const managed=signinManaged(v), open=doorMoreOpen;
  return '<h1 id="fsHeading">'+esc(t("Sign in to Etiuda Desk"))+'</h1>'
    +'<p class="fs-lede">'+esc(managed ? t("Sign in with a work Microsoft account. The organisation's IT department decides who uses Etiuda.")
      : t("Sign in with a work or personal account to use its licence or start a 14-day trial."))+'</p>' /* plant:door-line-managed */
    +'<p class="dz-rule">'+DOOR_COMPUTERS_GLYPH+'<span>'+esc(managed ? t("One person, up to three computers. Shared computers count as one.")
      : t("One person, on up to three computers."))+'</span></p>'
    +'<button type="button" class="dz-more" data-door-more aria-expanded="'+(open?"true":"false")+'" aria-controls="fsMore">'+doorMoreLabel(open)+'</button>'
    +'<ul class="dz-full" id="fsMore"'+(open?'':' hidden')+'>'+doorPoints(v).map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>';
}
function doorLeftLater(line){
  return '<h1 id="fsHeading">'+esc(t("Sign in to Etiuda Desk"))+'</h1>'+(line ? '<p class="fs-lede">'+esc(line)+'</p>' : "");
}
/* The press opens and closes the list where it stands, so nothing else on the screen moves or repaints. */
function doorMoreToggle(btn){
  doorMoreOpen=!doorMoreOpen;
  const list=typeof document!=="undefined" ? document.getElementById("fsMore") : null;
  if(list) list.hidden=!doorMoreOpen;
  btn.setAttribute("aria-expanded", doorMoreOpen ? "true" : "false");
  btn.innerHTML=doorMoreLabel(doorMoreOpen);
}
/* The providers' buttons and what stands under them: the line naming account kinds where it holds, and the quiet line on a computer
   that cannot keep a sign-in. Policy decides which providers are offered; none offered, none drawn. */
function doorProvidersHtml(v){
  if(!v.offered || !v.offered.length) return "";
  return signinProvidersHtml(v.offered, false)
    +(signinCapHolds(v) ? '<p class="sgn-cap">'+esc(t("A work, school or personal account."))+'</p>' : "")
    +(v.keeps===false ? '<p class="sgn-cap" data-door-keeps>'+esc(t("This computer cannot keep a sign-in, so Etiuda Desk asks for one again when the seat renews, at most every thirty days."))+'</p>' : ""); /* plant:door-keeps-line */
}
/* The one sentence over the providers' buttons, or in their place. */
function doorNoteHtml(text){
  return '<p class="door-off">'+esc(text)+'</p>';
}
/* The provider whose sign-in the person last pressed in this run, for the refusal that names it. */
let signinTried="";
/* The refusals signinSay has no words of its own for. */
const DOOR_GENERAL=["token","signin","signin-refused","signin-token","signin-unbound","signin-state","signin-none"];
/* A refusal, the service not reached or the clock out, said in one sentence above the providers' buttons, which are the way to try again.
   A reason with words of its own keeps them; the general one names the provider pressed. */
function doorRefusedLine(v){
  const r=v.said;
  if(r==="stale") return t("This computer's clock is more than five minutes wrong. Correct it and try again."); /* plant:door-clock-line */
  if(r==="unreached" || r==="signin-unreached" || r==="signin-timeout" || r==="signin-browser") return t("Cannot reach the sign-in service."); /* plant:door-unreached-line */
  if(r==="no-role" || (r==="signin-notassigned" && signinManaged(v))){ /* plant:door-no-role-line */
    const c=v.managed ? v.managed.contact : "";
    return t("Your organisation has not assigned this account an Etiuda role, so it cannot sign in here.")+" "
      +(c ? named(t("To ask for access: {CONTACT}."),"{CONTACT}",c) : t("Your IT department can assign one."));
  }
  if(DOOR_GENERAL.indexOf(r)>=0 && SIGNIN_NAMES[signinTried]) return named(t("{PROVIDER} sign-in did not complete."),"{PROVIDER}",SIGNIN_NAMES[signinTried]); /* plant:door-general-line */
  const s=signinSay(r, v);
  return [s[0], s[1]].filter(Boolean).join(" ");
}
/* The first sign-in's moments, as the shell's view tells them: the choice, the browser awaited, a refusal, no network, machine policy not yet
   read and a profile that kept no key. The left column stands the same through all but the last two, which say their moment in its line. */
function doorFirstHtml(v, ds){
  const offline=ds.state==="first-offline" || !ds.online;
  if(signinWaiting(v)){ const s=signinWaitingWords(v); return doorScreen(doorLeftLater(s[1]), doorNoteHtml(s[0]), ""); }
  if(signinStranded(v)){ const s=signinStrandedWords(v); return doorScreen(doorLeftLater(s[1]), doorNoteHtml(s[0]), ""); }
  let right="";
  if(v.busy){
    right='<h2 class="fs-rh">'+esc(t("Finish signing in in the browser"))+'</h2>'
      +'<p class="fs-rline">'+esc(t("Etiuda Desk completes the sign-in once the account is chosen."))+'</p>'+signinPreviewHtml(v)
      +'<ol class="fs-steps">'+[t("The browser opens the sign-in page."), t("The account is chosen there."), t("Etiuda Desk completes the sign-in.")]
        .map((s,i)=>'<li><span class="fs-step-n" aria-hidden="true">'+(i+1)+'</span><span>'+esc(s)+'</span></li>').join("")+'</ol>'
      +'<div class="sgn-acts door-acts">'+(v.link ? doorPress(t("Open the browser again"), false, "again", DOOR_AGAIN_GLYPH) : "")+doorPress(t("Cancel"), false, "stop", "", true)+'</div>'
      +(v.link ? signinLinkHtml(v.link, DOOR_COPY_GLYPH) : "");
  }else if(FAIL_FIRST.indexOf(v.said)>=0){
    right=doorNoteHtml(doorRefusedLine(v))+signinPreviewHtml(v)+doorProvidersHtml(v); /* plant:door-refused-providers */
  }else if(offline){
    right=doorNoteHtml(t("Signing in needs an internet connection. The buttons appear here by themselves once this computer is online."));
  }else{
    right=signinPreviewHtml(v)+doorProvidersHtml(v);
  }
  if(v.choosing) right+='<div class="sgn-acts door-acts">'+doorTextPress(t("Cancel"), "keep", true)+'</div>';
  return doorScreen(doorLeftFirst(v), right, "");
}
/* Whether the shell names an order page (shell/main.js buyAddress); none is set in a build without one, and then Buy is drawn nowhere. */
function buyOffered(){
  const h=eHost();
  try{ const s=h && typeof h.buyState==="function" ? h.buyState() : null; return !!(s && s.offer===true); }catch(e){ return false; }
}
/* A later run's one line: the moment the desk stopped in, said from what it kept. */
function doorLaterLine(v, ds){
  if(v.freed>0 && v.refused==="no-role") return signinNoRoleWords(v).filter(Boolean).join(" ");
  const day=at=>at ? doorDay(at, ds.now) : "";
  if(signinNoSeat(v) && (signinManaged(v) || v.licenceManaged)) /* plant:door-managed-full */
    return t("Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.");
  /* A seat refused with no request sent waits on no leader, so only the seat is spoken of. */
  if(signinNoSeat(v) && v.refused!=="trial-full" && !v.askLead && !v.joinWait && !(v.asked&&v.asked.length))
    return t("Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.");
  /* A stop with no date is said without one, and with no reason either as no seat for the account. */
  if(ds.state==="stopped" && !ds.stoppedAt)
    return deskWhySentence(ds.why, ds.lead) ? named(t("Etiuda Desk stopped: {WHY}. A licence, a purchase or a team leader's invitation restores it."),"{WHY}",deskWhySentence(ds.why, ds.lead))
      : signinSay("nolicence", v).join(" ");
  if(ds.state==="stopped" && ds.why==="own") return named(t("The licence for this account ended on {DATE}. A purchase or a team leader's invitation restores Etiuda Desk."),"{DATE}",day(ds.stoppedAt)); /* plant:door-licence-ended */
  if(ds.state==="stopped") return named(named(t("Etiuda Desk stopped on {DATE}: {WHY}. A licence, a purchase or a team leader's invitation restores it."),"{DATE}",day(ds.stoppedAt)),"{WHY}",deskWhySentence(ds.why, ds.lead)); /* plant:door-stopped-line */
  const pair=deskDoorLines(ds);
  return [pair[0], pair[1]].filter(Boolean).join(" ");
}
function doorLaterHtml(v, ds){
  const managedFull=signinNoSeat(v) && (signinManaged(v) || v.licenceManaged);
  const checkFilled=ds.state==="waiting";
  /* A freed or replaced seat holds no refresh token, so Check now would ask nothing, and the note's promise of it would not hold: only a sign-in. */
  const freed=ds.state==="freed";
  const replaced=ds.state==="replaced";
  const unchecked=ds.state==="unchecked";
  /* Where this computer's own sign-in is wanted again (`ask`) no check renews it: only a sign-in, said as the panel says it. */
  const asks=!!v.ask && !freed && !replaced;
  /* Signing in waits for machine policy, so nothing here asks for one: the line says why, and the way out stays. */
  const waits=signinWaiting(v);
  let acts="";
  if(waits) acts=""; /* plant:door-later-waits */
  else if(asks) acts=doorPress(t("Sign in again"), true, "another")+(!managedFull && buyOffered() ? doorPress(t("Buy a licence"), false, "buy") : "");
  else if(managedFull) acts=doorPress(t("Check now"), true, "check");
  else if(replaced) acts=doorPress(t("Sign in again"), true, "another"); /* plant:door-replaced-again */
  else if(unchecked) acts=doorPress(t("Sign in again"), true, "another")+doorPress(t("Check now"), false, "check");
  else{
    if(checkFilled) acts+=doorPress(t("Check now"), true, "check");
    if(buyOffered()) acts+=doorPress(t("Buy a licence"), !checkFilled, "buy"); /* plant:door-buy-order */
    if(!checkFilled && !freed) acts+=doorPress(t("Check now"), !buyOffered(), "check"); /* plant:door-freed-nocheck */
  }
  /* Where no order page is set the person with no seat is told what brings one. */
  const note=waits || asks || buyOffered() || managedFull || freed || replaced || unchecked ? "" : '<p class="sgn-cap door-nobuy">'+esc(t("A team leader's invitation gives a seat and appears here."))+'</p>'; /* plant:door-nobuy-line */
  /* A computer that keeps its account refuses a Sign out, so none is offered. */
  const leave=signinKeepsAccount(v) ? [] : [doorTextPress(t("Sign out"), "out", true)];
  const quiet=waits || managedFull ? [] : replaced || unchecked || asks ? leave : [doorTextPress(freed ? t("Sign in again") : t("Use another account"), "another")].concat(leave); /* plant:door-freed-again */
  /* Where another account's work is still in place (the shell's resetOthersHere), nothing on the desk is this one's to save. */
  const out=(waits || (ds.state!=="waiting" && !managedFull)) && !v.others; /* plant:door-waits-out */
  const wayOut=out ? '<div class="door-out"><button type="button" class="btn" data-door-save data-signin-act="save-own">'+esc(t("Save your own work as files…"))+'</button><p class="sgn-cap">'+esc(t("What this account made here can still be saved as files, in a folder of your choice: its own replies, its edits to a catalog's replies, and the flags it raised. Catalogs themselves are not saved."))+'</p></div>' : "";
  const p=signinParts(v), address=accountAddress();
  /* Who is signed in: the name, and under it the address where the sign-in brought one. */
  const right=signinIdentHtml({initial:p.initial, picture:p.picture, name:p.name, sub:address||p.sub, off:p.off})
    +(v.invited && v.invited.length ? signinInvitedHtml(v.invited, signinJoinRefused) : signinJoinRefused ? signinJoinRefusedHtml() : "")
    +'<div class="sgn-acts door-acts">'+acts+quiet.join("")+'</div>'+note+wayOut;
  return doorScreen(doorLeftLater(waits ? signinWaitingWords(v)[1] : asks ? signinSay("ask", v).join(" ") : doorLaterLine(v, ds)), right, "");
}
/* The full screen for the state `v` is told, or for sentences (b) and (c) when opts.doorKind says so. "" when nothing stands. A signed-in
   moment the door's own states do not draw (a renewal's refusal, an ask, a seat taken back) is the panel's content, its sentence the line. */
function firstSigninHtml(v, opts){
  const o=opts && typeof opts==="object" ? opts : {};
  if(o.doorKind==="no-signin") return doorBare(t("This build of Etiuda Desk cannot sign in."),
    t("It was made without a way to sign in, so no catalog opens here."));
  if(o.doorKind==="browser") return doorBare(t("Etiuda Desk works on the computer, as a desktop app."), t("In a browser, no catalog opens."));
  if(!v) return "";
  const ds=deskDoorState(v);
  if(ds.state==="replaced") return doorLaterHtml(v, ds); /* plant:door-later-replaced */
  if(ds.state==="waiting" || ds.state==="trial-over-org" || ds.state==="trial-over" || ds.state==="stopped" || ds.state==="freed" || ds.state==="unchecked") return doorLaterHtml(v, ds); /* plant:door-later-freed */
  if(ds.state==="first" || ds.state==="first-offline" || o.forceFirst) return doorFirstHtml(v, ds);
  if(!v.signedIn && signinShown(v)) return doorFirstHtml(v, ds); /* plant:door-first-moments */
  if(o.panel && v.signedIn){
    const d=signinDoor(v);
    if(!d) return "";
    const line=d.say ? [d.say[0], d.say[1]] : [d.heading||"", d.line||""];
    return doorScreen(doorLeftLater(line.filter(Boolean).join(" ")), signinPanelHtml(Object.assign({}, d, {heading:"", line:"", say:null, foot:""})), "");
  }
  return "";
}
function paintDoorBand(){
  const band=doorBandState(signinV);
  const el=$("#doorBand");
  if(el){
    el.hidden=!band.shown;
    el.setAttribute("aria-hidden", band.shown ? "false" : "true");
    el.innerHTML=band.shown ? '<span class="door-band-dot" aria-hidden="true"></span><span>'+esc(band.text)+'</span>' : "";
  }
  const btn=$("#signinBtn");
  if(!btn || typeof btn.querySelector!=="function") return; /* plant:door-band-dot */
  let dot=btn.querySelector(".door-btn-dot");
  if(band.dot){
    if(!dot) btn.insertAdjacentHTML("beforeend", '<span class="door-btn-dot" aria-hidden="true"></span>');
    btn.title=band.tip;
  }else if(dot) dot.remove();
  hooks.accountPainted();
}
/* THE DOOR'S CONTENT for the view `v`, whatever form draws it: {moment, ident, heading, line, say, calm, code, providers, cap, privacy, foot,
   acts: [{act, label, solid}]}; null where there is no door. The shell is separate from what it does: signinPanelHtml is the one
   form drawn today (a button in the header with a panel under it), and another form takes the same content. */
/* In the sign-in preview (shell/main.js signinPreviewing) every moment carries the copywriter's line, drawn in the frame, but the
   press's, whose heading is the line. */
function signinDoor(v){
  const d=signinDoorOf(v);
  /* The invitations waiting, wherever a signed-in door stands but a sign-in in the browser or a refusal of it. */
  if(d && v.signedIn && v.invited && v.invited.length && ["waiting","pressed","policy-waiting","stranded"].indexOf(d.moment)<0){ d.invited=v.invited; d.joinSaid=signinJoinRefused; }
  else if(d && v.signedIn && signinJoinRefused) d.joinSaid=true;
  /* A team this account leads, said here only on a desk with no team; on another team Settings alone says it. */
  if(d && signinOwnHere(v).length && ["waiting","pressed","policy-waiting","stranded"].indexOf(d.moment)<0) d.leads=signinOwnHere(v);
  if(d && v.signedIn && signinDoorRefused){ d.say=signinSay(signinDoorRefused==="keyring" ? "keyring-team" : "door", v); d.calm=false; d.sayKeyring=signinDoorRefused==="keyring"; } /* plant:door-keyring-said */
  if(d && v.signedIn && v.noKeyring) d.unkept=[t("No keyring is open on this computer, so the sign-in is not kept and each renewal asks for it again."), t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, keeps it.")]; /* plant:panel-unkept */
  if(d && v.preview && v.said!=="signin-preview") d.preview=t("Preview only.")+" "+t("Sign-in is not set up yet, so nothing here is sent.");
  return d;
}
function signinDoorOf(v){
  if(!signinShown(v)) return null;
  const p=signinParts(v), acct={act:"account", label:t("Account settings")};
  const ident={initial:p.initial, picture:p.picture, name:p.name, sub:p.sub, off:p.off};
  if(signinWaiting(v)) return {moment:"policy-waiting", say:signinWaitingWords(v)}; /* plant:door-waiting */
  if(signinStranded(v)) return {moment:"stranded", say:signinStrandedWords(v)};
  if(v.busy) return {moment:"waiting", heading:t("Finish signing in in the browser"),
    line:named(t("The {PROVIDER} sign-in page is open in the browser. Etiuda Desk completes the sign-in once the account is chosen there."),"{PROVIDER}",SIGNIN_NAMES[v.busy]),
    wait:named(t("Waiting for {PROVIDER}…"),"{PROVIDER}",SIGNIN_NAMES[v.busy]),
    acts:(v.link ? [{act:"again", label:t("Open the browser again")}] : []).concat([{act:"stop", label:t("Cancel")}]), link:v.link}; /* plant:waiting-again */
  if(!v.signedIn){
    if(FAIL_FIRST.indexOf(v.said)>=0){
      const s=signinSay(v.said, v);
      /* The account the organisation has not given access, as the product designer drew it: who, the refusal, whom to ask, Try again. */
      if(signinRefusedHere(v.said, v)) return {moment:"managed-refused", ident:{initial:"", name:t("Not signed in"), sub:"", off:false}, say:s,
        acts:[{act:"choose", label:t("Try again"), solid:true}]}; /* plant:door-refused-managed */
      return {moment:"refused", heading:s[0], line:s[1],
        /* The preview's press stopped nothing, so its way on is Back to the choice, never Try again. */
        acts:[ANOTHER_FOR.indexOf(v.said)>=0 ? {act:"choose", label:t("Use another account"), solid:true}
          : v.said==="signin-preview" ? {act:"choose", label:t("Back")} : {act:"choose", label:t("Try again"), solid:true}]};
    }
    return {moment:"before", heading:t("Sign in to Etiuda Desk"),
      line:t("Sign in to use your licence on this computer."),
      providers:v.offered, cap:signinCapHolds(v) ? t("Microsoft: a work, school or personal account. Google: a Workspace or personal account.") : "", privacy:t("This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name, address and picture. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see all three. Other team leaders and people on the same team see the name only."),
      foot:""};
  }
  const told=signinTold(v), toldDoor=()=>({moment:told.kind, ident, say:told.say, providers:told.providers ? v.offered : undefined, acts:told.acts.concat([acct])});
  if(told && told.kind==="pressed") return toldDoor();
  /* This account's seat taken back: said as the door says it, with the providers to sign in again. */
  if(v.freed>0 && deskDoorState(v).state==="freed"){ const fp=deskDoorLines(deskDoorState(v)); return {moment:"freed", ident, heading:fp[0], line:fp[1], providers:v.offered, acts:[acct]}; } /* plant:freed-moment */
  /* Another computer took this computer's place: said as the door says it, with the providers to sign in again. */
  if(v.refused==="replaced" && deskDoorState(v).state==="replaced"){ const rp=deskDoorLines(deskDoorState(v)); return {moment:"replaced", ident, heading:rp[0], line:rp[1], providers:v.offered, acts:[acct]}; } /* plant:replaced-moment */
  /* The relay refused this desk's seat: what that means to the person, never a fault of the team or its lead. */
  if(v.relaySeat) return {moment:"relayseat", ident, say:signinSay(v.relaySeat==="removed" ? "seat-removed" : "seat-renew", v), /* plant:relay-seat-moment */
    providers:v.relaySeat==="renew" ? v.offered : undefined, acts:[acct]};
  /* A seat freed because the organisation gave the account no role: its refusal, never a lead's taking back. */
  if(v.freed>0 && v.refused==="no-role") return {moment:"renewal", ident, say:signinSay("no-role", v), providers:v.offered, acts:[acct]};
  if(v.ask) return {moment:"ask", ident, say:signinSay("ask", v), providers:v.offered, acts:[acct]};
  if(told) return toldDoor();
  if(signinNoSeat(v)) return {moment:"noseat", ident, say:signinSay(v.refused, v, p), acts:[{act:"check", label:t("Check now"), solid:true}, acct]};
  /* The door's states 4 and 6, read from the one value. A refusal, a relay and a renewal still say what they said above. */
  const ds=deskDoorState(v);
  if(ds.state==="ended"){
    const endedPair=deskDoorLines(ds);
    /* No Ask press: the service's ask route is not what a lead's Roster reads under Asking to join, and this desk holds the leads' names, not
       the pseudonyms the route names them by, so the press would do nothing (22 November 2026). */
    const acts=[{act:"check", label:t("Check now"), solid:true}].concat(buyOffered() ? [{act:"buy", label:t("Buy")}] : [], [acct]); /* plant:panel-buy-order */
    return {moment:"ended", ident, heading:endedPair[0], line:endedPair[1], acts:acts,
      nobuy:buyOffered() ? "" : t("A team leader's invitation gives a seat and appears here."), /* plant:panel-nobuy-line */
    };
  }
  /* A Join waiting for the lead's confirm, said until the seat comes, whatever the trial does meanwhile. */
  if(v.joinWait && !signinSeatTaken(ds)) return {moment:"joinwait", ident, say:signinJoinWaitWords(v), acts:[{act:"check", label:t("Check now")}, acct]}; /* plant:joinwait-moment */
  const pair=deskDoorLines(ds);
  if(ds.state==="working") return {moment:"working", ident, heading:pair[0], line:pair[1], foot:deskSeatShort(ds), acts:[{act:"check", label:t("Check now")}, acct]}; /* plant:door-panel-working */
  /* ASK YOUR LEAD: the organisation's licence seats the people its leads add; beside it, never in its place, the person's own trial
     where it runs, which the service started at the sign-in. */
  if(v.askLead) return {moment:"asklead", ident, say:signinSay("asklead", v),
    acts:[{act:"check", label:t("Check now")}, acct],
    own:signinManaged(v)?null:v.seat==="held" && v.trialUntil ? signinOwnTrialWords(v) : null}; /* plant:asklead-trial-managed */
  /* No certificate: the service found no licence with a seat for this account. */
  if(v.seat==="none" || !v.seat) return {moment:"nolicence", ident, say:signinSay("nolicence", v),
    acts:[{act:"check", label:t("Check now"), solid:true}, acct]};
  /* A managed computer's seat, as the product designer drew it: who decides, and the seat with when it was last checked; no code and no button. */
  if(signinManaged(v) && !signinUnread(v) && v.reached && v.seat==="held" && !(!p.team && v.doors.length)) return {moment:"managed", ident, /* plant:door-managed */
    say:[t("Managed by your organisation."), t("Your organisation gave this account its seat on this desk. Its IT department decides who uses Etiuda here, and with which account.")],
    foot:named(t("Seat held · checked {WHEN}"),"{WHEN}",signinWhen(v.at))};
  /* A team on the relay under this licence: one press asks to join it, and its lead's Studio lets a person it knows in. */
  if(!p.team && v.seat==="held" && v.doors.length) return {moment:"doors", ident, heading:t("A team on this licence"),
    line:t("This licence has a team. If the team leader has accepted this account before, a request to join adds this computer as soon as the team leader's Studio receives it. Otherwise the team leader can send an invitation."),
    doors:v.doors, acts:[acct]};
  /* Any seated person without a team works without a team. deskOnly is no longer read for behaviour. */
  if(!p.team && v.reached && v.seat==="held") return {moment:"noteam", ident, heading:t("Working without a team"),
    line:t("Etiuda Desk works with the catalogs on this computer."), /* plant:panel-desk-only */
    acts:[{act:"check", label:t("Check now")}, acct]};
  const out={moment:"signed", ident, team:p.team ? p.teamName+(p.team.name && p.team.lead ? " · "+named(t("Led by {LEAD}"),"{LEAD}",p.team.lead) : "") : t("No team yet"), acts:[acct]};
  if(!v.reached){ out.moment="offline"; out.say=signinSay("offline", v); out.calm=true; out.acts=[{act:"check", label:t("Check now")}, acct]; }
  else if(v.seat==="lapsed"){ out.moment="lapsed"; out.say=signinSay("lapsed", v); out.calm=true; out.acts=[{act:"check", label:t("Check now")}, acct]; }
  return out;
}

/* ---- the drawing, shared by the panel and Account ------------------------------------------------------------------------ */
const ICON_PERSON='<svg class="ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="6.8" r="3.2"/><path d="M3.6 17c.7-3.2 3.3-5 6.4-5s5.7 1.8 6.4 5"/></svg>';
const LOGO={
  microsoft:'<svg class="sgn-lg" width="21" height="21" viewBox="0 0 21 21" aria-hidden="true" focusable="false"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg>',
  google:'<svg class="sgn-lg" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>'
};
/* The providers' own buttons, the same size, in their own words; `row` side by side, else stacked. The trusted click the preload
   names is the button's data-e-open. */
function signinProvidersHtml(ids, row){
  return '<div class="sgn-provs'+(row?' sgn-row':'')+'">'+ids.map(id=>'<button type="button" class="sgn-p '+esc(id)+'" data-e-open="signin" data-e-provider="'+esc(id)+'">'
    +(LOGO[id]||"")+'<span>'+esc(id==="microsoft" ? t("Sign in with Microsoft") : id==="google" ? t("Sign in with Google") : SIGNIN_NAMES[id])+'</span></button>').join("")+'</div>';
}
function signinAvatarHtml(initial, off, big, picture){
  if(picture) return '<span class="sgn-av pic'+(big?' l':'')+(off?' off':'')+'" aria-hidden="true"><img src="'+esc(picture)+'" alt=""></span>'; /* plant:avatar-picture */
  return '<span class="sgn-av'+(big?' l':'')+(off?' off':'')+'" aria-hidden="true">'+(initial ? esc(initial) : ICON_PERSON)+'</span>';
}
/* With no name written, the line under it ("Signed in with ...") is the bold one, alone. */
function signinIdentHtml(ident){
  const bold=ident.name || ident.sub, under=ident.name ? ident.sub : "";
  return '<div class="sgn-id">'+signinAvatarHtml(ident.initial, ident.off, true, ident.picture)+'<div><b>'+esc(bold)+'</b>'
    +(under?'<small>'+esc(under)+'</small>':'')+'</div></div>';
}
/* The sign-in's Copy, the code's and the link's alike: both labels stacked in one cell, so the button keeps the wider of the two
   and nothing moves when "Copied" stands in for SIGNIN_COPIED_MS after a copy (signinCopied). */
function signinCopyHtml(act, glyph){
  return '<button type="button" class="btn sgn-copy" data-signin-act="'+esc(act)+'">'+(glyph||"")+'<span>'+esc(t("Copy"))+'</span><span>'+esc(t("Copied"))+'</span></button>';
}
/* THE JOIN ROWS (board 1017): each waiting invitation, who invites and to which team, with one Join naming its place; under them the
   refusal's one line where the last Join was refused. In the row's own form, as the doors are drawn. */
function signinInvitedHtml(invited, refused){
  return (invited||[]).map(x=>'<div class="sgn-code sgn-invite" data-signin-invite-row><span>'+esc(signinInvitedLine(x))+signinLeavesHtml(x)+'</span>'
    +signinInviteJoinHtml(x)+'</div>').join("")
    +(refused ? signinJoinRefusedHtml() : "");
}
/* THE TEAMS THIS ACCOUNT LEADS that this desk may join, in the invitation's own row and with its Join; `signinOwnHere` those of a desk on no team (`noteam` where its Join
   takes the account off one elsewhere). */
function signinOwnHere(v){ return v.signedIn ? (v.own||[]).filter(x=>!x.leaves || x.noteam) : []; }
function signinOwnHeading(own){ return own.length>1 ? t("Your teams") : t("Your team"); }
function signinOwnTeam(x){ return x.team && !isDefaultName(x.team, accountName()) ? x.team : ""; }
function signinOwnLine(x){
  const team=signinOwnTeam(x), says=team ? named(t("This account leads {TEAM}."),"{TEAM}",team) : t("This account leads a team.");
  return [says, ownLeavesSaid(x.leaves, team, x.noteam)].filter(Boolean).join(" ");
}
function signinOwnJoinHtml(x){
  return '<button type="button" class="btn primary" data-signin-act="own" data-signin-own="'+esc(String(x.n))+'">'+esc(t("Join"))+'</button>';
}
function signinOwnHtml(own){
  return own.map(x=>'<div class="sgn-code sgn-invite" data-signin-own-row><span>'+esc(signinOwnLine(x))+'</span>'+signinOwnJoinHtml(x)+'</div>').join("");
}
/* A TEAM THIS ACCOUNT LEFT, in Account: asked for again by one press, or that the request waits; declined, the press stands. */
function signinAgainLine(x){
  const left=x.team ? named(t("This account left {TEAM}."),"{TEAM}",x.team) : x.lead ? named(t("This account left a team led by {LEAD}."),"{LEAD}",x.lead) : t("This account left a team.");
  return left+" "+(x.asked ? t("The request to join again is waiting for the team leader.") : x.declined ? t("The request to join again was declined.") : t("The team leader decides on a request to join again."));
}
function signinAgainHtml(x){
  return x.asked ? "" : '<button type="button" class="btn primary" data-signin-act="rejoin" data-signin-again="'+esc(String(x.n))+'">'+esc(t("Ask to join"))+'</button>';
}
/* Under a row's line, the team its Join takes the person off; nothing on a row whose Join is gone. */
function signinLeavesSaid(x){ return x.ended ? "" : leavesSaid(x.leaves, x.team, x.lead); }
function signinLeavesHtml(x){
  const said=signinLeavesSaid(x);
  return said ? '<small>'+esc(said)+'</small>' : "";
}
/* A row's Join, or none where the lead's Accept it offers has ended (the shell's `ended`): the service would no longer take it. */
function signinInviteJoinHtml(x){
  if(x.ended) return ""; /* plant:offered-no-join */
  return '<button type="button" class="btn primary" data-signin-act="join" data-signin-invite="'+esc(String(x.n))+'">'+esc(t("Join"))+'</button>';
}
/* The team in a row's sentence: its own name, else the default from the lead who invites or accepted. A row naming no team has none, and one
   passed on names the licence's owner as its lead, who gives the team no name. */
function signinInvitedTeam(x){
  const own=x.team && !isDefaultName(x.team, x.lead) ? x.team : "";
  return own || (x.id && !x.passed ? teamSaid("", x.lead) : ""); /* plant:invited-default */
}
/* A LEAD'S ACCEPT THAT WAITS FOR THIS ACCOUNT'S PRESS: who accepted and which team, and its end; once ended, that it ended. One passed to
   the licence's owner (`passed`) says its Join sends the request to the owner, whom it names, and no end: the press is what sends it. One on
   no team names none. Nothing stands in for a missing team. */
function signinOfferedLine(x){
  const day=x.until ? doorDay(x.until, Date.now()) : "", team=signinInvitedTeam(x);
  if(x.ended) return named(team ? named(t("The time to join {TEAM} ended on {DATE}."),"{TEAM}",team) : t("The time to join ended on {DATE}."),"{DATE}",day); /* plant:offered-ended-line */
  if(x.passed) return x.lead ? named(t("This request needs the licence owner's approval: {OWNER}. Select Join to send it."),"{OWNER}",x.lead) : t("This request needs the licence owner's approval. Select Join to send it."); /* plant:offered-passed-line */
  const line=team ? named(x.lead ? named(t("{LEAD} has accepted the request to join {TEAM}."),"{LEAD}",x.lead) : t("The team leader has accepted the request to join {TEAM}."),"{TEAM}",team)
    : x.lead ? named(t("{LEAD} has accepted this account's request."),"{LEAD}",x.lead) : t("The team leader has accepted this account's request."); /* plant:offered-teamless */
  return day ? line+" "+named(t("Join by {DATE}."),"{DATE}",day) : line;
}
/* The heading over invitation rows: "Request accepted" where every row is a lead's Accept that stands (not passed on, not ended), "Request
   to join" where every row is a lead's Accept but not all stand, else "Invitation". */
function signinInviteHeading(rows){
  const r=rows||[];
  if(r.length && r.every(x=>x.offered && !x.passed && !x.ended)) return t("Request accepted"); /* plant:offered-heading */
  return r.length && r.every(x=>x.offered) ? t("Request to join") : t("Invitation"); /* plant:offered-heading-request */
}
function signinInvitedLine(x){
  if(x.offered) return signinOfferedLine(x); /* plant:offered-line */
  /* An address not yet confirmed brings neither name: the nameless line. */
  const team=signinInvitedTeam(x);
  if(!x.lead && !team) return x.until ? t("This account is invited to join a team.")+" "+named(t("Open until {DATE}."),"{DATE}",doorDay(x.until, Date.now())) : t("This account is invited to join a team.");
  /* A lead with no name has the line's own nameless form; nothing stands in for the name. */
  const line=x.lead && x.id && team!==x.team ? named(t("{LEAD} invites this account to their team."),"{LEAD}",x.lead) /* plant:invite-unnamed */
    : !team ? named(t("{LEAD} invites this account."),"{LEAD}",x.lead) : named(x.lead ? named(t("{LEAD} invites this account to join {TEAM}."),"{LEAD}",x.lead) : t("This account is invited to join {TEAM} by its team leader."),"{TEAM}",team); /* plant:invite-nameless */
  return x.until ? line+" "+named(t("Open until {DATE}."),"{DATE}",doorDay(x.until, Date.now())) : line;
}
/* `kind` the shell's refusal, "stale" where the service refused the request's time, or "full" where no desk seat is free, or "signin" where the desk's seat was freed; in each case the invitation stays for another Join. */
function signinJoinRefusedHtml(kind){
  const k=typeof kind==="string" ? kind : signinJoinRefused;
  if(k==="stale") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This computer's clock is more than five minutes out, so the sign-in service did not take the request.")+" "+t("Nothing changed. Once the clock is right, try again."))+'</p>'; /* plant:join-stale-said */
  if(k==="signin") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("Sign in again, then select Join."))+'</p>';
  /* A Join refused as removed from the team's licence: the designer's Join form, the door keeping the full words. */
  if(k==="removed") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This account was removed from this team's licence, so it cannot join the team. The licence's owner or an administrator can add it again."))+'</p>'; /* plant:join-removed-said */
  if(k==="cannot-join") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This account cannot join this team. Nothing was changed."))+'</p>'; /* plant:join-cannot-said */
  if(k==="full") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("No seat is free on this licence. Select Join again when one is free."))+'</p>'; /* plant:join-full-said */
  /* An offered row's Join that took no seat (the shell's signinOfferSaid). */
  if(k==="offer-ended") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("The time to join has ended. Ask the team leader for an invitation."))+'</p>'; /* plant:offer-ended-said */
  if(k==="offer-waiting") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This request is no longer accepted and waits for an answer again."))+'</p>'; /* plant:offer-waiting-said */
  if(k==="offer-passed") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("The request to join now waits for the licence owner."))+'</p>'; /* plant:offer-passed-said */
  if(k==="offer-refused") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("The team leader refused the join. Ask the team leader for an invitation."))+'</p>'; /* plant:offer-refused-said */
  if(k==="unreached") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("The sign-in service could not be reached."))+'</p>'; /* plant:offer-unreached-said */
  if(k==="keyring") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(signinSay("keyring-team", signinV).join(" "))+'</p>'; /* plant:join-keyring-said */
  return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This invitation could not be accepted. Ask the team leader for a new one."))+'</p>';
}
/* The request a Join left waiting for the lead's confirm: the drawn head, and the line naming the provider and the lead. */
function signinJoinWaitWords(v){
  const hasName=!!v.joinWait && v.joinWait!=="-"; /* plant:wait-nameless */
  return [t("The request to join is waiting."), named(named(hasName ? t("Address not verified by {PROVIDER}. The team leader confirms it next: {LEAD}. This computer then takes its seat automatically.")
    : t("Address not verified by {PROVIDER}. The team leader confirms it next. This computer then takes its seat automatically."),
    "{PROVIDER}",SIGNIN_NAMES[v.signedIn]||""),"{LEAD}",v.joinWait)];
}
/* Whether the seat a Join waited for is here: a team's, the organisation's or the person's own licence. */
function signinSeatTaken(ds){ return ds.state==="working" && (ds.seatOn==="team" || ds.seatOn==="org" || ds.seatOn==="own"); }
/* The doors offered, one row each with Ask to join: a team the desk knows by name is said so, any other by its relay and its lead's print. */
function signinDoorSaid(d){
  const name=teamNameOf({name:d.name, lead:d.leadName}), by=d.leadName;
  const said=name ? (by ? t("{TEAM}, led by {LEAD}") : "{TEAM}").split("{TEAM}").map(x=>esc(named(x,"{LEAD}",by))).join('<span data-i18n-skip>'+esc(name)+'</span>')
    : esc(teamDefaultName(by));
  return said ? '<span class="sgn-door-team">'+said+'</span>' /* plant:door-named */
    : '<span class="k">'+esc(d.host)+'</span><code>'+esc(d.print)+'</code>';
}
function signinDoorsHtml(doors){
  return doors.map(d=>'<div class="sgn-code" data-signin-door-row>'+signinDoorSaid(d)
    +'<button type="button" class="btn primary" data-signin-act="door" data-signin-door="'+esc(String(d.n))+'">'+esc(t("Ask to join"))+'</button></div>').join("");
}
function signinActsHtml(acts){
  return '<div class="sgn-acts">'+acts.map(a=>'<button type="button" class="btn'+(a.solid?' primary':'')+'" data-signin-act="'+esc(a.act)+'">'+esc(signinCheckWords(a.act, a.label))+'</button>').join("")+'</div>';
}
/* State 4: the way on and Buy on their own row, then the quiet presses under the rule. */
function signinEndedActsHtml(acts){
  const on=acts.filter(a=>a.solid||a.act==="buy"), rest=acts.filter(a=>!(a.solid||a.act==="buy"));
  const btn=a=>'<button type="button" class="btn'+(a.solid?' primary':'')+'" data-signin-act="'+esc(a.act)+'">'+esc(signinCheckWords(a.act, a.label))+'</button>';
  return '<div class="door-on-row">'+on.map(btn).join("")+'</div><div class="sgn-acts">'+rest.map(btn).join("")+'</div>';
}
/* The preview's line, as the panel and Account draw it, its first sentence the bold one; "" outside the preview. */
function signinPreviewHtml(v){
  return v && v.preview ? '<p class="sgn-cap sgn-preview" data-signin-preview><b>'+esc(t("Preview only."))+'</b> <span>'
    +esc(t("Sign-in is not set up yet, so nothing here is sent."))+'</span></p>' : "";
}
/* The sign-in link while the browser is awaited, last in the waiting state wherever it is drawn: the line in the preview line's
   form, then the link in a read-only field that never wraps, a click selecting all of it, and the code's own Copy; "" with no link. */
function signinLinkHtml(link, glyph){
  if(!link) return "";
  return '<div class="sgn-link" data-signin-link><p class="sgn-cap"><b>'+esc(t("Browser did not open?"))+'</b> <span>'
    +esc(t("Paste this link into a browser on this computer."))+'</span></p><div class="sgn-link-row"><input type="text" class="sgn-link-f" readonly'
    +' spellcheck="false" autocomplete="off" aria-label="'+esc(t("Paste this link into a browser on this computer."))+'" value="'+esc(link)+'">'
    +signinCopyHtml("copylink", glyph)+'</div></div>';
}
/* Form B's panel: the door's content in the panel's own type, the cannot-be-done moments as its heading and line, no box. The
   preview's line follows the heading and line, just before what they are about. */
function signinPanelHtml(d){
  let h="";
  if(d.ident) h+=signinIdentHtml(d.ident);
  if(d.heading) h+='<h4>'+esc(d.heading)+'</h4>';
  if(d.line) h+='<p class="sgn-lede">'+esc(d.line)+'</p>';
  if(d.preview) h+=signinPreviewHtml({preview:true});
  if(d.wait) h+='<div class="sgn-wait">'+esc(d.wait)+'</div><div class="sgn-run" aria-hidden="true"></div>';
  if(d.team) h+='<p class="sgn-ln">'+esc(d.team)+'</p>';
  /* ONE FIX SENTENCE A BLOCK (the designer's rule): where two or more of the no-keyring lines stand in the panel, each says what it
     cannot do and the fix follows once, after the last of them; a join refused, drawn last, carries it. */
  const joinKeyring=!!d.joinSaid && signinJoinRefused==="keyring";
  const fixOnce=[!!d.sayKeyring, !!d.unkept, joinKeyring].filter(Boolean).length>1; /* plant:fix-once */
  const fixHtml='<p class="sgn-cap" data-keyring-fix>'+esc(t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, makes it available."))+'</p>';
  if(d.say) h+='<p class="sgn-say'+(d.calm?' calm':'')+'"><b>'+esc(d.say[0])+'</b><span>'+esc(fixOnce && d.sayKeyring ? "" : d.say[1])+'</span></p>';
  if(d.unkept) h+='<p class="sgn-cap" data-signin-unkept>'+esc(fixOnce ? d.unkept[0] : d.unkept.join(" "))+'</p>'+(fixOnce && !joinKeyring ? fixHtml : "");
  if(d.invited && d.invited.length) h+=signinInvitedHtml(d.invited, d.joinSaid); /* plant:panel-invited */
  else if(d.joinSaid) h+=signinJoinRefusedHtml();
  if(d.leads) h+='<h4>'+esc(signinOwnHeading(d.leads))+'</h4>'+signinOwnHtml(d.leads);
  if(d.doors && d.doors.length) h+=signinDoorsHtml(d.doors);
  if(d.providers && d.providers.length) h+=signinProvidersHtml(d.providers, false);
  if(d.cap) h+='<p class="sgn-cap">'+esc(d.cap)+'</p>';
  if(d.privacy) h+='<p class="sgn-cap">'+esc(d.privacy)+'</p>';
  if(d.acts && d.acts.length){
    if(d.moment==="ended") h+=signinEndedActsHtml(d.acts); /* plant:door-panel-rows */
    else h+=signinActsHtml(d.acts);
  }
  if(d.nobuy) h+='<p class="sgn-cap door-nobuy">'+esc(d.nobuy)+'</p>';
  if(d.own) h+='<p class="sgn-say sgn-own"><b>'+esc(d.own[0])+'</b><span>'+esc(d.own[1])+'</span></p>';
  if(d.link) h+=signinLinkHtml(d.link);
  if(d.foot) h+='<p class="sgn-ft">'+esc(d.foot)+'</p>';
  return h;
}

/* ---- form B: the header's button and its panel --------------------------------------------------------------------------- */
let signinOpen=false, signinChoosing=false;
/* A press at a door the shell refused, said where it was pressed until the next act or the panel closes. */
let signinDoorRefused=false;
/* A Join the shell answered refused, said under the invitations until the next act. */
let signinJoinRefused=false;
/* Who else draws the view: Settings registers its repaint here, so this module imports nothing above it. */
const signinTellers=[];
function signinOnChange(fn){ if(typeof fn==="function") signinTellers.push(fn); }
function signinTell(){ signinTellers.forEach(fn=>{ try{ fn(); }catch(e){ /* a closed screen */ } }); }
function paintSigninButton(){
  const wrap=$("#signinWrap"), btn=$("#signinBtn");
  if(!wrap || !btn) return;
  const v=signinV, show=signinShown(v);
  wrap.hidden=!show;
  if(!show){ closeSigninPanel(); return; }
  const p=signinParts(v), word=t("Sign in");
  btn.classList.toggle("on", signinOpen || !!v.busy);
  if(v.signedIn){
    btn.innerHTML=signinAvatarHtml(p.initial, p.off, false, p.picture);
    btn.setAttribute("aria-label", t("Account"));
    btn.title=t("Account");
  } else {
    btn.innerHTML=ICON_PERSON+'<span class="sgn-w">'+esc(word)+'</span>';
    btn.setAttribute("aria-label", word);
    btn.title=word;
  }
  paintDoorBand();
}
/* THE PANEL IS THE DESK'S ASK BUBBLE, hung from the account button for as long as it is open, its pointer under the button's middle;
   a repaint while it stands writes into the same bubble and places it again, since the new content takes the pointer with it. */
let signinBub=null;
function paintSigninPanel(){
  if(!signinOpen) return;
  const d=signinChoosing && !signinV.busy ? signinDoor(Object.assign({}, signinV, {signedIn:"", said:""})) : signinDoor(signinV);
  if(!d){ closeSigninPanel(); return; }
  /* Its one act, where it has only one, is the bubble's primary, as the Join bubble's is. */
  const lone=d.acts && d.acts.length===1 && d.acts[0].act==="account" && !d.acts[0].solid;
  const html=signinPanelHtml(lone ? Object.assign({}, d, {acts:[Object.assign({}, d.acts[0], {solid:true})]}) : d);
  if(signinBub && signinBub.wrap.isConnected){
    signinBub.wrap.dataset.moment=d.moment;
    signinBub.wrap.innerHTML=html;
    signinBub.place();
    return;
  }
  const b=openTeamBubble({id:"signinPanel", cls:"sgn-bub", html:html, origin:()=>$("#signinBtn"), width:300, hang:true,
    onClose:()=>{ if(signinBub && signinBub.close===b.close) signinBub=null; }, onEscape:()=>closeSigninPanel(true)});
  if(!b) return;
  signinBub=b;
  b.wrap.dataset.moment=d.moment;
  b.wrap.setAttribute("aria-label", t("Account"));
  signinClicks(b.wrap);
}
function signinOpenNow(){ return signinOpen; }
function openSigninPanel(){
  signinOpen=true;
  if(signinV.invited.length || signinOwnHere(signinV).length){ inviteShut=inviteKey(signinV); if(inviteClose) inviteClose(); }
  paintSigninPanel();
  paintSigninButton();
  const btn=$("#signinBtn");
  if(btn) btn.setAttribute("aria-expanded","true");
}
function closeSigninPanel(back){
  const btn=$("#signinBtn");
  const was=signinOpen;
  signinOpen=false;
  signinChoosing=false;
  signinDoorRefused=false;
  if(signinBub){ const close=signinBub.close; signinBub=null; close(); }
  if(btn){ btn.setAttribute("aria-expanded","false"); btn.classList.toggle("on", !!signinV.busy); }
  if(was && back && btn) try{ btn.focus({preventScroll:true}); }catch(e){}
  if(was && syncWaiting){ const again=syncWaiting; syncWaiting=null; again(); }
}
/* WHETHER ANOTHER ACCOUNT IS SEATED NOW than the one last seated, in this run or before it (desk-owner.js deskOwnerOther): as the shell
   tells people apart, by the view's `who`. Asked only at the shell's own word, which follows the names it puts on the desk; a view read in
   between may lack them. */
let deskWho=null, deskWhoLeft=false, deskLeaving=false;
function deskChangedHands(){
  if(!deskWho) deskWho=deskOwnerKept(); /* plant:person-across-start */
  if(deskWho && !deskWorks()){ if(!signinV.signedIn) deskWhoLeft=true; return false; }
  if(!signinV.signedIn) return false;
  const was=deskWho, left=deskWhoLeft, now=deskWho=deskOwnerTake(signinV.signedIn, was ? was.salt : "", signinV.who);
  deskWhoLeft=false;
  if(!was) return false;
  return deskOwnerOther(was, now, left);
}
/* The view changed: the button, the open panel, and Settings where it is open. The panel opens by itself only when a sign-in's
   answer comes back, never at start. */
function signinChanged(v, answered){
  if(deskLeaving) return; /* plant:another-leaving */
  signinV=signinRead(v);
  if(!signinV.signedIn) closeTeamBubble("eSignOutAsk");
  signinHasView=true;
  /* The door stays up until the page has gone: the shell says a sign-in more than once. */
  if(deskChangedHands() && typeof hooks.startForAnother==="function"){ deskLeaving=true; hooks.startForAnother(); return; } /* plant:another-person */
  paintSigninButton();
  signinLeftSay(signinV);
  if(firstSigninOpen || firstSigninPending){
    if(!deskWorks()){ if(firstSigninOpen) paintFirstSignin(); signinTell(); return; } /* plant:door-close-works */
    closeFirstSignin(); signinTell(); return;
  }
  if(raiseDoor()){ signinTell(); return; }
  if(deskWorks() && firstSigninWaits.length) tellFirstSigninClosed();
  if(answered && signinShown(signinV) && !signinV.busy) signinOpen=true;
  if(signinOpen) paintSigninPanel();
  syncInviteAsk();
  signinTell();
}
function signinCall(name, arg){
  const h=signinHost();
  if(!h || typeof h[name]!=="function") return Promise.resolve(null);
  try{ return Promise.resolve(h[name](arg)).catch(()=>null); }catch(e){ return Promise.resolve(null); }
}
/* `text` to the clipboard; resolves true once the clipboard took it, false otherwise. */
function signinCopy(text){
  if(!text) return Promise.resolve(false);
  try{ if(navigator.clipboard&&window.isSecureContext) return navigator.clipboard.writeText(text).then(()=>true, ()=>false); }catch(e){}
  return Promise.resolve(false);
}
const SIGNIN_COPIED_MS=1500;
/* The Copy pressed reads "Copied" for SIGNIN_COPIED_MS, then "Copy" again. */
function signinCopied(btn){
  if(!btn || !btn.classList) return;
  btn.classList.add("sgn-done");
  clearTimeout(btn.sgnCopied);
  btn.sgnCopied=setTimeout(()=>btn.classList.remove("sgn-done"), SIGNIN_COPIED_MS);
}
/* SIGN OUT may first send what has not synced: its label says so while the shell is at it, and a second press does nothing. */
let signinOutBusy=false;
const SIGNOUT_WRITE_MS=2000;
function signinOutRepaint(){
  if(signinOpen) paintSigninPanel();
  signinTell();
}
function signinOutPress(now){
  if(signinOutBusy) return;
  signinOutBusy=true;
  signinOutRepaint();
  closeTeamBubble(SIGNOUT_ASK);
  try{ eDeskFlush(); }catch(e){}
  /* The file for the team leader is written first, so a change just made is sent with the rest, or counted; Sign out never waits on it for long. */
  const written=new Promise(done=>{ done(typeof hooks.writeDeskBranch==="function" ? hooks.writeDeskBranch() : null); }).catch(()=>{});
  Promise.race([written, new Promise(done=>setTimeout(done, SIGNOUT_WRITE_MS))]).then(()=>signinCall("signinOut", now===true)).then(v=>{
    signinOutBusy=false;
    if(v) signinChanged(v, false);
    signinOutRepaint();
    if(v && v.unsent) signOutAsk(v.unsent);
  });
}
/* A SIGN OUT WHOSE SEND FAILED ASKS FIRST, at the button pressed, with how many changes wait and for whom; Cancel, Escape and a click
   beside the question stay signed in. While it stands the number follows what goes through; told that everything was sent, it signs out. */
const SIGNOUT_ASK="eSignOutAsk", SIGNOUT_LOOK_MS=1000;
function signOutAskHead(u){
  const team=u.team|0, own=u.own|0;
  if(team && own) return counted(team+own,"{N} changes have not been sent to the team leader or your other computers yet.",
    "{N} changes have not been sent to the team leader or your other computers yet.");
  if(team) return counted(team,"{N} change has not been sent to the team leader yet.","{N} changes have not been sent to the team leader yet.");
  /* Own changes that cannot be counted have no number. */
  return own ? counted(own,"{N} change has not been sent to your other computers yet.","{N} changes have not been sent to your other computers yet.")
    : t("Changes on this computer may not have reached your other computers yet.");
}
function signOutAsk(u){
  const origin=()=>Array.from(document.querySelectorAll('[data-signin-act="out"]')).find(el=>el.getClientRects().length) || $("#signinBtn");
  /* Escape is taken on the window, ahead of a screen's own on the document. */
  const onEsc=e=>{ if(e.key!=="Escape") return; e.preventDefault(); e.stopPropagation(); closeTeamBubble(SIGNOUT_ASK); };
  let look=0;
  const b=openTeamBubble({id:SIGNOUT_ASK, labelId:SIGNOUT_ASK+"H", dismissOnOutside:true, origin:origin, onClose:()=>{ clearInterval(look); look=0; removeEventListener("keydown",onEsc,true); },
    html:'<h3 id="'+SIGNOUT_ASK+'H">'+esc(signOutAskHead(u))+'</h3><p class="ec-sub">'
      +esc(t("Unsent changes stay on this computer and are sent when this account signs in here again."))+'</p>'
      +'<div class="tour-actions"><button type="button" class="btn" data-signout="out">'+esc(t("Sign out"))+'</button>'
      +'<button type="button" class="btn primary" data-signout="stay">'+esc(t("Cancel"))+'</button></div>'});
  if(!b) return;
  addEventListener("keydown",onEsc,true);
  look=setInterval(()=>signinCall("signinOut","look").then(v=>{
    /* An answer that arrives after the question has gone does nothing. */
    if(!v || !look) return;
    if(v.sent){ b.close(); signinOutPress(true); }
    else if(v.unsent) b.wrap.querySelector("h3").textContent=signOutAskHead(v.unsent);
    else if(!signinRead(v).signedIn){ signinChanged(v, false); signinOutRepaint(); }
  }), SIGNOUT_LOOK_MS);
  b.wrap.querySelector('[data-signout="out"]').onclick=()=>{ b.close(); signinOutPress(true); };
  const stay=b.wrap.querySelector('[data-signout="stay"]');
  stay.onclick=()=>b.close();
  stay.focus();
}
/* One act of the door or of Account, by its data-signin-act; `btn` the button pressed. */
function signinAct(act, btn){
  signinDoorRefused=false;
  signinJoinRefused=false;
  if(act==="account"){ closeSigninPanel(); if(typeof hooks.openSettings==="function") hooks.openSettings("account"); return; }
  if(act==="save-own"){ return typeof hooks.saveOwnWork==="function" ? hooks.saveOwnWork() : Promise.resolve(null); }
  if(act==="copylink"){
    return signinCopy(signinV.busy ? signinV.link : "").then(ok=>{ if(ok) signinCopied(btn); return ok; });
  }
  if(act==="join"){
    const n=Number(btn && btn.getAttribute ? btn.getAttribute("data-signin-invite") : NaN);
    const x=Number.isInteger(n) ? signinV.invited.filter(i=>i.n===n)[0] : null;
    if(!x) return Promise.resolve(null);
    /* The row's Join asks first, in the confirm (team-join.js openInviteConfirm), and the Invitation bubble gives way to it. Pressed in a
       bubble, the confirm hangs from the account button; pressed on the door or in Account, from the Join itself. */
    const inBub=!!(btn && typeof btn.closest==="function" && btn.closest("#eInviteAsk, #signinPanel"));
    if(inviteClose){ inviteShut=inviteKey(signinV); inviteClose(); }
    if(inBub && signinOpen) closeSigninPanel();
    const onDoor=!!(btn && typeof btn.closest==="function" && btn.closest("#firstSignin"));
    openInviteConfirm({n:n, lead:x.lead, name:x.team, team:x.id, until:x.until ? doorDay(x.until, Date.now()) : "", origin:inBub ? null : btn,
      leaves:x.leaves, offered:x.offered===true, passed:x.passed===true, fromSel:onDoor ? '#firstSignin [data-signin-act="join"][data-signin-invite="'+n+'"]' : "", /* plant:confirm-offered-pass */
      onJoin:k=>signinJoinYes(k).then(r=>{ if(inBub && r && r.refused) openSigninPanel(); return r; })}); /* plant:join-confirm-first */
    return Promise.resolve(null);
  }
  if(act==="own"){
    const n=Number(btn && btn.getAttribute ? btn.getAttribute("data-signin-own") : NaN);
    if(!signinV.own.some(x=>x.n===n)) return Promise.resolve(null);
    const inBub=!!(btn && typeof btn.closest==="function" && btn.closest("#eInviteAsk"));
    if(inviteClose){ inviteShut=inviteKey(signinV); inviteClose(); }
    return signinCall("signinOwn", n).then(r=>{
      const no=r && r.refused ? String(r.refused) : "";
      signinOwnRefused(no); signinChanged(signinNow(), false);
      if(no && inBub) openSigninPanel();
      return r;
    });
  }
  if(act==="rejoin"){
    const n=Number(btn && btn.getAttribute ? btn.getAttribute("data-signin-again") : NaN);
    if(!signinV.again.some(x=>x.n===n && !x.asked)) return Promise.resolve(null);
    return signinCall("signinRejoin", n).then(r=>{ signinOwnRefused(r && r.refused ? String(r.refused) : ""); signinChanged(signinNow(), false); return r; });
  }
  if(act==="choose"){ signinChoosing=true; signinV=Object.assign({}, signinV, {said:""}); paintSigninPanel(); if(firstSigninOpen) paintFirstSignin(); signinTell(); return; }
  if(act==="stop"){ signinCall("signinStop"); return; }
  if(act==="again"){ signinCall("signinAgain"); return; }
  if(act==="check"){ signinCheckPress(); return; }
  if(act==="out"){ signinOutPress(); return; }
  if(act==="door"){
    const n=Number(btn && btn.getAttribute ? btn.getAttribute("data-signin-door") : NaN);
    if(!Number.isInteger(n)) return;
    return signinCall("signinDoor", n).then(r=>{ signinDoorRefused=r && r.refused==="door" ? true : r && r.refused==="keyring" ? "keyring" : false; /* plant:door-keyring-kept */ signinChanged(signinNow(), false); });
  }
  if(act==="another" || act==="keep"){ signinChoosing=act==="another"; if(firstSigninOpen) paintFirstSignin(); signinTell(); }
}
/* A Join of the account's own team the shell refused, said where a door's or a Join's refusal is: `kind` one of a Join's with words of its own that
   name no invitation, else that the team is no longer offered here. */
function signinOwnRefused(kind){
  if(["stale","signin","removed","unreached"].indexOf(kind)>=0) signinJoinRefused=kind;
  else if(kind) signinDoorRefused=kind==="keyring" ? "keyring" : true;
}
/* The confirm's Join on invitation `n`: the shell's Join, its refusal said under the rows until the next act. */
function signinJoinYes(n){
  signinJoinRefused=false;
  return signinCall("signinJoin", n).then(r=>{ signinJoinRefused=r && r.refused ? String(r.refused) : false; signinChanged(signinNow(), false); return r; }); /* plant:join-act */
}
/* A provider's button, anywhere: the preload has already named the trusted click; the shell runs the rest. The answer opens the
   header's panel only for a press made there: one made in Account (`here` "account") is answered in Account alone. */
/* The account's own sign-in again, in the browser; where no account is known here, Settings' Account. */
function signinAgain(){
  const v=signinNow();
  if(v && v.signedIn) signinStart(v.signedIn, "account");
  else if(typeof hooks.openSettings==="function") hooks.openSettings("account");
}
function signinStart(id, here){
  signinChoosing=false;
  signinTried=String(id||"");
  /* What this copy still owes the disk goes first: another account seated by this press has what was here set aside, and a write
     arriving after that would land in its content. */
  try{ eDeskFlush(); }catch(e){} /* plant:start-flush */
  signinCall("signIn", id).then(v=>{ if(v) signinChanged(v, here!=="account"); });
}
function signinChoosingNow(){ return signinChoosing; }
function signinJoinRefusedNow(){ return signinJoinRefused; }
/* THE INVITATIONS ASKED FROM THE ACCOUNT BUTTON (board 1017): a blue bubble hung from it while invitations wait and the panel is shut,
   one row each with its Join, the refusal's line under them; Not now leaves these invitations to the panel and Account for this run. */
let inviteShut="", inviteClose=null;
function inviteKey(v){ const own=signinOwnHere(v); return JSON.stringify((v.invited||[]).map(x=>[x.n, x.lead, x.team, x.leaves]).concat(own.length ? [own] : [])); }
function syncInviteAsk(){
  if(typeof document==="undefined" || typeof document.createElement!=="function") return;
  const v=signinV, btn=$("#signinBtn");
  const own=signinOwnHere(v);
  const want=v.signedIn && (((v.invited.length || own.length) && inviteKey(v)!==inviteShut) || (signinJoinRefused && !!inviteClose)) && !signinOpen
    && !firstSigninOpen && !!btn && btn.getClientRects().length>0;
  if(inviteClose) inviteClose();
  if(!want) return;
  /* The sample's offer gives way, as it does to the join bubble and the told notice (team-join.js). */
  const offer=document.getElementById("eCatalogOffer");
  if(offer) dismissNode(offer);
  const el=document.createElement("div");
  el.className="bub bub-ask e-invite-bub";
  el.id="eInviteAsk";
  el.setAttribute("role","dialog");
  el.setAttribute("aria-labelledby","eInviteAskT");
  const head=(id,s)=>'<h3'+(id ? ' id="eInviteAskT"' : "")+'>'+esc(s)+'</h3>';
  el.innerHTML=(v.invited.length || !own.length ? head(true, signinInviteHeading(v.invited))+signinInvitedHtml(v.invited, signinJoinRefused) : "")
    +(own.length ? head(!v.invited.length, signinOwnHeading(own))+signinOwnHtml(own) : "")
    +'<div class="tour-actions"><button type="button" class="btn" data-invite-shut>'+esc(t("Not now"))+'</button></div>';
  const key=inviteKey(v);
  const close=()=>{ removeEventListener("keydown", onEsc, true); if(inviteClose===close) inviteClose=null; if(dropHang) dropHang(); el.remove(); };
  const shut=()=>{ inviteShut=key; signinJoinRefused=false; close(); };
  const onEsc=e=>{ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); shut(); } };
  addEventListener("keydown", onEsc, true);
  el.addEventListener("click", e=>{ const b=e.target && e.target.closest ? e.target.closest("button") : null; if(b && b.hasAttribute("data-invite-shut")) shut(); });
  signinClicks(el);
  inviteClose=close;
  document.body.appendChild(el);
  const dropHang=hangBubble(el, ()=>$("#signinBtn"), {width:380});
}
function signinDoorRefusedNow(){ return signinDoorRefused; }
/* A click in the link's field selects all of it. */
function signinLinkSelect(f){ try{ f.select(); }catch(e){ /* a field gone with the wait */ } }
function signinClicks(root){
  if(!root) return;
  root.addEventListener("click", e=>{
    const f=e.target && e.target.closest ? e.target.closest(".sgn-link-f") : null;
    if(f){ signinLinkSelect(f); return; }
    const b=e.target && e.target.closest ? e.target.closest("button") : null;
    if(!b) return;
    if(b.hasAttribute("data-door-more")){ doorMoreToggle(b); return; }
    if(b.dataset.eOpen==="signin"){ signinStart(b.dataset.eProvider); return; }
    if(b.dataset.signinAct) signinAct(b.dataset.signinAct, b);
  });
}
/* ---- sync across computers: what the shell's storeRow answers (shell/sync/store.cjs), the row's words and the one bubble ---------
   The page is told a line (SYNC_LINES), the switch, whether policy holds it, the
   reason, the pause's start and what to say once; never a key, a store or a token. */
const SYNC_LINES=["on","off","ending","marking","org-off","unavailable","anew","first","checking","unconnected","resuming","signin-refused","again","spent","refused","lapsed","paused","conflict","full","noseat","ask","removed"];
function syncRead(v){
  const o=v && typeof v==="object" ? v : {};
  if(o.shown!==true || SYNC_LINES.indexOf(o.line)<0) return {shown:false, line:"", on:false, held:false, why:"", since:0, say:"", aside:"", at:0, ledgered:false};
  return {shown:true, line:o.line, on:o.on===true, held:o.held===true, why:typeof o.why==="string" ? o.why.slice(0,40) : "",
    since:Number.isFinite(o.since) && o.since>0 ? o.since : 0, say:typeof o.say==="string" ? o.say.slice(0,40) : "",
    aside:o.aside==="start" || o.aside==="kept" ? o.aside : "", at:Number.isFinite(o.at) && o.at>0 ? o.at : 0, ledgered:o.ledgered===true};
}
function syncNow(){
  const h=eHost();
  if(!h || typeof h.storeState!=="function") return syncRead(null);
  try{ return syncRead(h.storeState()); }catch(e){ return syncRead(null); }
}
/* Why a Turn off everywhere has not reached the person's other computers (the copywriter's section 16). */
function syncMarkWords(why, provider){
  if(why==="refused") return t("our service turned down this computer's last request");
  if(why==="unreached") return t("this computer cannot reach our service");
  return named(t("your {PROVIDER} account is not signed in here or could not be reached"),"{PROVIDER}",SIGNIN_NAMES[provider]||"Microsoft");
}
/* Whether the account's keys wait for a sign-in in the browser on this computer: the row's own button asks for it. */
function syncWantsSignin(s){ return !!s && ((s.line==="refused" || s.line==="marking") && s.why==="browser" || s.line==="refused" && s.why==="replaced"); } /* plant:sync-replaced */
/* The row's line, beside the feature's name; "alone", the bubble's, which names it. */
function syncUnavailable(why, alone){
  if(why==="keyring") return t("Taking your catalogs, edits and settings to your other computers needs a keyring, and none is open on this computer.")+" "+t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, makes it available."); /* plant:sync-keyring */
  return named(alone ? t("Sync across computers is not available on this account: {REASON}.")
    : t("Not available on this account: {REASON}."),"{REASON}",t("this computer cannot keep it locked for this Windows account"));
}
/* Taken off the account's list by the relay: "cap" (64 at most, this one longest without use) or "other" (another computer of the account). */
function syncRemovedWords(why){
  return why==="cap" ? t("This computer no longer syncs: this account syncs at most 64 computers, and this one had gone longest without use. What it already holds stays readable here. Turning sync on here again brings it back, though another computer may then stop syncing the same way.")
    : t("This computer no longer syncs: sync was turned off for it on another of this account's computers. What it already holds stays readable here. Turning sync on here again brings it back.");
}
/* A passing failure's reason, which side was not reached, in words the person can check (the copywriter's section 15). */
function syncPassingWords(why, refused){
  if(why==="stale") return t("this computer's clock is more than five minutes out"); /* plant:sync-stale */
  if(refused) return t("our service turned down this computer's last request");
  if(why==="rate") return t("our service is busy");
  return t("this computer cannot reach our service");
}
function syncPassing(s){
  const frame=s.line==="spent" || s.line==="refused" ? t("Sync paused: {REASON}. Retries on next start and daily.")
    : s.at ? named(t("Sync paused: {REASON}. Retries at {TIME}."),"{TIME}",
      new Date(s.at).toLocaleTimeString(uiLang()==="pl" ? "pl-PL" : "en-GB",{hour:"2-digit", minute:"2-digit"}))
    : t("Sync paused: {REASON}. Retries automatically.");
  return named(frame,"{REASON}",syncPassingWords(s.why, s.line==="refused"));
}
/* THE ROW'S THREE STATES, from the line the shell answers: "syncing" while changes flow, "stopped" while nothing flows though nothing
   is switched off, "off" where the person (or the organisation) has it off. The lines stay the shell's; the page draws these three. */
const SYNC_RUNNING=["on","conflict","first","checking","anew","resuming"];
function syncState(s){
  if(!s || s.shown!==true) return "";
  if(s.line==="org-off" || (s.on!==true && (s.line==="off" || s.line==="ending" || s.line==="marking"))) return "off";
  return s.on===true && SYNC_RUNNING.indexOf(s.line)>=0 ? "syncing" : "stopped";
}
/* WHAT A CLEAR MADE NOW DOES TO THE ACCOUNT'S OTHER COMPUTERS: "on" where sync is on and this account's sync state holds a ledger that
   will merge, so the items' absence is published at the next merge whatever the look says (checking, paused, offline, refused);
   "off" where that ledger is kept with the switch off, the absence published when sync is turned on again; "" with no ledger. */
function syncClearKind(){
  const s=syncNow();
  if(s.ledgered!==true) return "";
  if(s.on!==true) return "off"; /* plant:sync-clear-off */
  return "on"; /* plant:sync-carries */
}
function syncStateWords(state){
  return state==="syncing" ? t("Syncing") : state==="stopped" ? t("Not syncing") : t("This computer only");
}
/* The reason behind a press of the row, for view `s`, the person signed in with `provider`; "" where the state says it all. */
function syncLine(s, provider){
  if(s.line==="on" || s.line==="off" || s.line==="first" || s.line==="checking" || s.line==="resuming") return "";
  if(s.line==="org-off") return t("Your organisation has not turned this on.");
  if(s.line==="ending") return t("Off everywhere. The synced copy is deleted as soon as this computer reaches our service.");
  if(s.line==="marking" && s.why==="browser") return t("Off on this computer. To end sync on your other computers too, sign in again in the browser.");
  if(s.line==="marking") return named(t("Off on this computer, but not yet everywhere: {CAUSE}, so your other computers have not been told. Etiuda Desk tries again by itself."),"{CAUSE}",syncMarkWords(s.why, provider));
  if(s.line==="unavailable") return syncUnavailable(s.why);
  if(s.line==="anew") return t("Turned off everywhere from another computer. Your organisation keeps sync on for this computer, so a new synced copy starts from what is on it.");
  if(s.line==="unconnected") return t("Not connected yet. Sync starts once this computer reaches our service.");
  if(s.line==="signin-refused") return t("Sync paused while sign-in is refused.");
  if(s.line==="refused" && s.why==="browser") return t("Sync starts after you sign in again in the browser. Changes made here meanwhile are kept, and are sent then."); /* plant:sync-browser */
  if(s.line==="refused" && s.why==="replaced") return t("The keys to your synced copy were replaced on another computer. Sign in again in the browser to go on syncing. Changes made here that were not yet sent are kept, and are sent afterwards.");
  if(s.line==="again" || s.line==="spent" || s.line==="refused") return syncPassing(s);
  /* A lapse with no reason known. */
  if(s.line==="lapsed") return t("Sync paused while offline. Resumes when connected.");
  if(s.line==="paused") return named(t("Paused since {DATE}. It resumes when this computer reaches our service."),"{DATE}",dateWords(s.since));
  if(s.line==="conflict") return t("Changed on two computers. The newer change is in use.");
  if(s.line==="full") return t("Sync is full, so new changes stay on this computer until something is removed.");
  if(s.line==="noseat") return t("Sync paused until this account holds a seat.");
  if(s.line==="ask") return t("Account sync did not complete. Etiuda Desk retries on next start and daily.");
  if(s.line==="removed") return syncRemovedWords(s.why);
  return "";
}
/* One sentence for each team left, by the team's name where this desk knows the team, else the sentence that names none. */
function signinLeftLines(v){
  return v.left.map(x=>{
    if(x.why==="no-seat") return signinTrialFullWords().join(" "); /* plant:left-no-seat-say */
    const l=x.team ? teamLeads().find(y=>y.team===x.team) : null, name=l ? teamSaid(teamNameOf(l), l.lead) : "";
    return name ? named(t("This account now works on its own licence and has left {TEAM}. Ending that licence's subscription returns it to {TEAM} while the team's trial lasts."),"{TEAM}",name) /* plant:left-team-name */
      : t("This account now works on its own licence and has left the team it was on. Ending that licence's subscription returns it to that team while the team's trial lasts.");
  });
}
/* THE TEAMS LEFT, said from the account control until Dismiss, which the shell keeps (signinLeftSeen); not while the account panel is
   open, as syncSay. Gone by itself once the shell stops saying them. */
const signinLeftGone=new Set();
let signinLeftUp="";
function signinLeftSay(v){
  if(typeof document==="undefined" || typeof document.getElementById!=="function") return;
  const left=v.left.filter(x=>!signinLeftGone.has(x.at)), want=left.map(x=>x.at).join(), up=document.getElementById("eSigninLeft");
  if(up && want===signinLeftUp) return;
  if(up) up.remove();
  signinLeftUp="";
  const btn=$("#signinBtn");
  if(!want || signinOpen || !btn || !btn.getClientRects().length) return;
  signinLeftUp=want;
  const ats=left.map(x=>x.at);
  syncNoticeBubble("eSigninLeft", signinLeftLines({left}).join(" "), "", ()=>$("#signinBtn"), false, ()=>{
    ats.forEach(at=>signinLeftGone.add(at)); signinLeftUp=""; signinCall("signinLeftSeen", ats); }); /* plant:left-dismiss */
}
let syncWaiting=null;
function syncNoticeBubble(id, headText, tailText, anchor, primary, onDismiss, extra){
  const prev=document.getElementById(id); if(prev) prev.remove();
  const d=document.createElement("div");
  d.id=id; d.className="bub bub-ask e-sync-said"; d.setAttribute("role","status");
  const p=document.createElement("p");
  p.textContent=headText+(tailText||"");
  d.appendChild(p);
  const row=document.createElement("div"); row.className="tour-actions";
  if(extra && extra.label){
    const o=document.createElement("button");
    o.type="button"; o.className="btn"; o.textContent=extra.label;
    o.onclick=extra.onClick;
    row.appendChild(o);
  }
  const x=document.createElement("button");
  x.type="button"; x.className=primary ? "btn primary" : "btn"; x.textContent=t("Close");
  x.onclick=()=>{ d.remove(); if(onDismiss) onDismiss(); };
  row.appendChild(x); d.appendChild(row);
  document.body.appendChild(d);
  hangBubble(d, anchor);
  return d;
}
/* SAID ONCE, FROM THE ACCOUNT CONTROL: the set-aside where one was made, that sync is on, at the sign-in that made the person's store, or
   why it is not available. The shell hands each until the page says it was shown (storeSaid), so a second view never says it again; while
   the account panel is open, it waits for the panel to close, since both hang from the one button. */
function syncSay(s){
  const wantAside=s.aside==="start" || s.aside==="kept";
  const wantSay=!!s.say && !document.getElementById("eSyncSaid");
  if(!wantAside && !wantSay) return;
  /* A set-aside is said by nothing (the owner's word): the earlier account's content goes to the dated folder under Previous account
     quietly, and the shell is told it was handled. */
  if(!wantSay){ const h0=eHost(); try{ if(h0 && typeof h0.storeSaid==="function") h0.storeSaid(); }catch(e){ /* the shell has gone */ } return; }
  const btn=$("#signinBtn");
  if(!btn || !btn.getClientRects().length) return;
  if(signinOpen){
    if(!syncWaiting) syncWaiting=()=>syncSay(syncNow());
    return;
  }
  if(wantSay){
    const words=s.say==="on" ? t("Your catalogs, edits and settings now follow you to every computer you sign in on. You can turn this off in Account.")
      : s.say==="capped" || s.say==="taken-off" ? syncRemovedWords(s.say==="capped" ? "cap" : "other")
      : syncUnavailable(s.say, true);
    const i=words.indexOf(". ");
    /* Where policy holds the switch, the line's last sentence, which says it can be turned off, is not said. */
    const tail=(i<0 || (s.say==="on" && s.held===true)) ? "" : " "+words.slice(i+2); /* plant:say-held */
    syncNoticeBubble("eSyncSaid", i<0 ? words : words.slice(0,i+1), tail, ()=>$("#signinBtn"), false);
  }
  const h=eHost();
  try{ if(h && typeof h.storeSaid==="function") h.storeSaid(); }catch(e){ /* the shell has gone */ } /* plant:sync-said-told */
}
/* Conversations of this account's that were kept too long and removed: said each time the desk opens to it, until dismissed. */
function tabsRemovedSay(){
  const h=signinHost();
  if(!h || typeof h.tabsRemoved!=="function") return;
  setTimeout(()=>{
    let at=0;
    try{ at=h.tabsRemoved(); }catch(e){ /* the shell has gone */ }
    if(!(at>0) || doorHolds()) return;
    syncNoticeBubble("eTabsRemoved",
      named(t("Open conversations left on this computer were removed on {DATE}, because they are kept for 30 days. Nothing else was removed."),"{DATE}",dateWords(at)), "",
      ()=>$("#signinBtn"), false, ()=>{ try{ h.tabsRemovedSeen(); }catch(e){ /* the shell has gone */ } });
  },1400);
}
/* What a Sign out means for the open conversations, or "" where the shell does not say. */
function signoutTabsWords(){
  const h=signinHost();
  return !h || typeof h.tabsSealed!=="boolean" ? "" : h.tabsSealed ? t("After signing out, open conversations stay on this computer, encrypted, for 30 days, and come back if this account signs in here in that time.")
    : t("This computer cannot encrypt open conversations. After signing out, they are lost when Etiuda Desk quits or another account signs in.");
}
/* The row's conflict line was painted where the person sees it: the shell stops counting the versions kept so far; they stay kept. */
function syncOpened(){
  const h=eHost();
  try{ if(h && typeof h.storeOpened==="function") h.storeOpened(); }catch(e){ /* the shell has gone */ }
}
const syncTellers=[];
function syncOnChange(fn){ if(typeof fn==="function") syncTellers.push(fn); }
function syncChanged(){
  const s=syncNow();
  syncSay(s);
  syncTellers.forEach(fn=>{ try{ fn(s); }catch(e){ /* a closed screen */ } });
}
/* The switch: "on", or off "here" or "everywhere"; resolves the new view once the shell has acted. */
function syncSet(what){
  const h=eHost();
  if(!h || typeof h.storeSet!=="function") return Promise.resolve(syncNow());
  try{ return Promise.resolve(h.storeSet(what)).catch(()=>null).then(()=>syncNow()); }catch(e){ return Promise.resolve(syncNow()); }
}
function wireSignin(){
  const h=signinHost();
  if(!h) return;
  signinLeftSay(signinNow());
  deskChangedHands(); /* plant:person-at-boot */
  firstSigninPending=firstSigninDue();
  if(typeof h.onSignin==="function") h.onSignin(v=>signinChanged(v, false));
  if(typeof h.onStore==="function") h.onStore(()=>syncChanged());
  const btn=$("#signinBtn"), wrap=$("#signinWrap"), fs=$("#firstSignin");
  const inPanel=n=>!!(wrap && wrap.contains(n)) || !!(signinBub && signinBub.wrap.contains(n));
  if(btn) btn.onclick=e=>{ e.stopPropagation(); if(signinOpen) closeSigninPanel(true); else openSigninPanel(); };
  if(fs){
    signinClicks(fs);
  }
  addEventListener("pointerdown", e=>{ if(signinOpen && wrap && !inPanel(e.target)) closeSigninPanel(false); });
  addEventListener("keydown", e=>{
    if(e.key==="Escape" && signinOpen && wrap && inPanel(document.activeElement)){ e.stopPropagation(); closeSigninPanel(true); }
  }, true);
  paintSigninButton();
  syncSay(syncNow());
  if(!doorHolds()) tabsRemovedSay();
  syncInviteAsk();
}

export {
  SIGNIN_NAMES,
  buyOffered,
  bootFirstSignin,
  closeFirstSignin,
  deskWorks,
  doorDay,
  signinPaid,
  paidOverWords,
  doorAsk,
  doorHolds,
  signinLeftLines,
  firstSigninDue,
  firstSigninOpenNow,
  firstSigninStands,
  firstSigninKeys,
  onFirstSigninClosed,
  whenDoorLowers,
  paintFirstSignin,
  signinAct,
  signinJoinYes,
  signinCheckWords,
  signinActsHtml,
  signinChanged,
  signinChoosingNow,
  signinOpenNow,
  closeSigninPanel,
  signinClicks,
  signinInvitedHtml,
  signinInvitedLine,
  signinLeavesSaid,
  signinInviteJoinHtml,
  signinInviteHeading,
  signinOwnHeading,
  signinOwnLine,
  signinOwnJoinHtml,
  signinAgainLine,
  signinAgainHtml,
  signinOwnHtml,
  signinJoinRefusedHtml,
  signinJoinRefusedNow,
  signinJoinWaitWords,
  signinCopyHtml,
  signinCopy,
  signinCopied,
  SIGNIN_COPIED_MS,
  signinDoor,
  deskDoorState,
  deskDoorLines,
  deskSeatShort,
  doorBandState,
  firstSigninHtml,
  signinDoorRefusedNow,
  signinIdentHtml,
  signinLinkHtml,
  signinLinkSelect,
  signinManaged,
  signinStranded,
  signinStrandedWords,
  signinWaiting,
  signinWaitingWords,
  signinUnread,
  signinKeepsAccount,
  signoutTabsWords,
  signinCapHolds,
  signinNow,
  signinOnChange,
  signinPanelHtml,
  signinDoorsHtml,
  signinParts,
  signinPreviewHtml,
  signinProvidersHtml,
  signinRead,
  signinSay,
  signinNoSeat,
  signinTold,
  signinStart,
  signinAgain,
  signinShown,
  signinWhen,
  syncClearKind,
  syncChanged,
  syncWantsSignin,
  syncLine,
  syncNow,
  syncOnChange,
  syncOpened,
  syncRead,
  syncSay,
  syncState,
  syncStateWords,
  syncSet,
  wireSignin
};
