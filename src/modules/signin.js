/* THE PERSON'S OWN SIGN-IN ON THE PAGE (board 980): what the shell says of it, the door in the header and the words of each
   moment. The shell holds the tokens, the browser, the service and seat.json; the page is told the providers offered, who is
   signed in by provider and how the seat stands, and shows nothing where no provider is offered, so a desk
   with no registration configured looks as it did. Settings' Account draws the same view with signinParts. */
import { $ as $dom } from "./dom.js";
/* The page draws only where there is a document: headless, every handle is none and the paint passes by. */
const $=s=>typeof document==="undefined" ? null : $dom(s);
import { eHost, eOpenSetAside } from "./host.js";
import { esc } from "./esc.js";
import { t, uiLang, hugDottedGround } from "./ui-lang.js";
import { agentName, accountName, accountAddress } from "./agent.js";
import { teamLeads, teamNameOf, openTeamBubble, openInviteConfirm } from "./team-join.js";
import { hooks } from "./hooks.js";
import { catalogLoaded } from "./catalog-boot.js";
import { hangBubble } from "./bubble.js";
import { dismissNode } from "./motion.js";
import { eDeskFlush } from "./storage.js";

/* "lab" is offered only by the sign-in lab (shell/main.js signinLabRead), never by a desk installed or packaged. */
const SIGNIN_NAMES={microsoft:"Microsoft", google:"Google", lab:"Lab"};
/* The shell's answer as the page keeps it; every field checked, so a missing host reads as nothing offered. */
/* What the service said the account pays and what it holds (board 1020), as the shell's view hands it: the provider, whether it gave a portal (never
   its address), and the newest held payment's kind, provider and day; null where neither. Settings draws them (settings.js buyPays, payHeldRow). */
function signinPayRead(b){
  if(!b || typeof b!=="object") return null;
  const prov=p=>p==="stripe" || p==="paddle";
  const p=b.pays && typeof b.pays==="object" && prov(b.pays.provider) ? {provider:b.pays.provider, portal:b.pays.portal===true} : null;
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
    deskOnly: !!signedIn && o.deskOnly===true,
    askLead: !!signedIn && o.askLead===true,
    trialUntil: !!signedIn && Number.isFinite(o.trialUntil) && o.trialUntil>0 ? o.trialUntil : 0,
    /* The leads an open join request waits on, as the service names them (the shell keeps plain names only); none where it names none. */
    asked: signedIn && Array.isArray(o.asked) ? o.asked.filter(n=>typeof n==="string" && n && n.length<=120).slice(0,8) : [], /* plant:read-asked */
    /* The invitations waiting for this account, by their place in the shell's list (board 1017), and the lead a Join waits on. */
    invited: signedIn ? signinInvitedRead(o.invited) : [], /* plant:read-invited */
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
      && /^[0-9a-f]{16}$/.test(String(d.print))).slice(0,16).map(d=>({n:d.n, host:d.host, print:String(d.print)})) : [],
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
    holding: signedIn ? signinHoldingRead(o.holding) : null,
    /* The account's computers as the service counted them beside the seat, {held, of}; null where it named none, and Account says the rule. */
    computers: signedIn && o.computers && Number.isSafeInteger(o.computers.held) && Number.isSafeInteger(o.computers.of) && o.computers.of>=1 && o.computers.of<=16
      && o.computers.held>=0 && o.computers.held<=o.computers.of ? {held:o.computers.held, of:o.computers.of} : null, /* plant:read-computers */
    trials: signedIn ? signinTrialsRead(o.trials) : null,
    registered: o.registered===true /* plant:read-registered */
  };
}
function signinInvitedRead(v){
  if(!Array.isArray(v)) return [];
  const name=s=>typeof s==="string" && s.length<=120 ? s : "";
  return v.filter(x=>x && Number.isInteger(x.n) && x.n>=0 && x.n<8).slice(0,8)
    .map(x=>({n:x.n, lead:name(x.lead), team:name(x.team), id:/^t-[0-9a-f]{16}$/.test(String(x.id)) ? String(x.id) : "", until:signinTimeRead(x.until), confirm:x.confirm===true}));
}
function signinTimeRead(v){ return Number.isSafeInteger(v) && v>0 && v<=8.64e15 ? v : 0; } /* plant:read-time */
const SIGNIN_HOLDING_ON=["trial", "studio-trial", "own", "team", "org"];
function signinHoldingRead(h){
  if(!h || typeof h!=="object" || SIGNIN_HOLDING_ON.indexOf(h.on)<0) return null; /* plant:read-holding */
  const out={on:h.on, ends:signinTimeRead(h.ends)};
  if(h.on==="team" && typeof h.lead==="string" && h.lead.length<=120 && h.lead.trim() && !/[<>]/.test(h.lead) && !/[\x00-\x1f\x7f-\x9f]/.test(h.lead)) out.lead=h.lead; /* plant:read-lead */
  return out;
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
    contact:typeof m.contact==="string" && m.contact.length<=200 ? m.contact : "", stranded:m.stranded===true, keeps:m.keeps!==false, waiting:m.waiting===true};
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
      + (catalogLoaded() ? " "+t("Etiuda keeps working with the catalog it has.") : "")]; /* plant:refused-catalog */
}
/* An account its organisation gives no Etiuda role (a managed installation, or the service's "no-role"): what to do, and whom to ask
   where SupportContact names someone, as the refusal above does (the copywriter, 2026-11-14). */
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
      + " " + (offered ? t("Everything else on this desk works as before; only signing in waits.")
        : t("Everything else on this desk works as before."))];
}
/* MACHINE POLICY HAS NOT ANSWERED (the shell's policyWaits): signing in waits for it, said in its own words and never as a managed
   computer. */
function signinWaiting(v){ return !!(v && v.managed && v.managed.waiting); } /* plant:waiting-page */
function signinWaitingWords(){ /* plant:waiting-words */
  return [t("Waiting for the organisation's settings"),
    t("Etiuda could not yet read what the organisation's IT set for this computer, so signing in waits. It tries again by itself, every few seconds at first and then once a minute, and everything already on this computer works as before.")];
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
let firstSigninPending=false, firstSigninOpen=false, firstSigninWaits=[];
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
  const d=signinDoor(signinV);
  const ds=deskDoorState(signinV);
  const doorish=ds.state==="waiting"||ds.state==="trial-over-org"||ds.state==="trial-over"||ds.state==="stopped"||ds.state==="first"||ds.state==="first-offline";
  el.innerHTML=doorish || d ? firstSigninHtml(signinV, {forceFirst:!doorish && d.moment==="before", panel:true}) : firstSigninHtml(signinV, {doorKind:"no-signin"});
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
  if(el) doorFocus(el, "");
}
function closeFirstSignin(){
  if(!firstSigninPending && !firstSigninOpen) return;
  firstSigninPending=false;
  firstSigninOpen=false;
  doorMoreOpen=false;
  if(typeof document!=="undefined"){
    document.body.classList.remove("e-first-signin");
    const el=$("#firstSignin");
    if(el){ el.hidden=true; el.setAttribute("aria-hidden","true"); el.innerHTML=""; }
  }
  tellFirstSigninClosed();
}
function bootFirstSignin(land){
  if(!firstSigninPending && !firstSigninOpen && !firstSigninDue()) return;
  if(!firstSigninDue()){ if(firstSigninOpen) closeFirstSignin(); firstSigninPending=false; tellFirstSigninClosed(); return; }
  firstSigninPending=true;
  const run=()=>{
    if(!firstSigninDue()){ closeFirstSignin(); return; }
    openFirstSignin();
  };
  if(typeof land==="function") land(run); else run();
}
/* The trial the ask-your-lead panel names, from the certificate's end. Where the desk holds no seat to read, it is Studio's trial that
   runs when Etiuda's own fourteen days are past and Studio's end is not. */
function signinOwnTrialWords(v, ds){
  const pastOwn=ds.now>0 && ds.deskEnd>0 && ds.now>ds.deskEnd && ds.studioEnd>ds.now; /* plant:own-trial-past */
  if(pastOwn){
    const d=doorDay(ds.deskEnd, ds.now), s=doorDay(ds.studioEnd, ds.now);
    return [named(t("Etiuda Studio's trial · until {STUDIO_END}"),"{STUDIO_END}",s),
      named(t("Etiuda's own fourteen days ended on {DESK_END}. The Etiuda Studio trial on this account began later and covers Etiuda too."),"{DESK_END}",d)];
  }
  return [t("This account's own trial is running."),
    named(t("Fourteen days, until {DATE}, on up to three computers. A lead can add this account at any time, without waiting for the trial to end."),"{DATE}",signinDay(v.trialUntil))];
}
/* A day as the panel says one: "27 Nov". */
function signinDay(at){
  return new Date(at).toLocaleDateString(uiLang()==="pl" ? "pl-PL" : "en-GB",{day:"numeric", month:"short"});
}
/* A day as the door's lines say one: "1 December", with the year when the date is in another year. */
function doorDay(at, now){
  const d=new Date(at), lang=uiLang()==="pl" ? "pl-PL" : "en-GB";
  const opt={day:"numeric", month:"long"};
  if(d.getFullYear()!==new Date(now>0?now:Date.now()).getFullYear()) opt.year="numeric"; /* plant:door-day-year */
  return d.toLocaleDateString(lang, opt);
}
function signinWhen(at){
  if(!at) return "";
  const d=new Date(at), now=new Date(), lang=uiLang()==="pl" ? "pl-PL" : "en-GB";
  const time=d.toLocaleTimeString(lang,{hour:"2-digit", minute:"2-digit"});
  if(d.toDateString()===now.toDateString()) return t("today, {TIME}").split("{TIME}").join(time);
  return d.toLocaleDateString(lang,{day:"numeric", month:"short"})+", "+time;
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
    teamName: team ? (team.name || (team.lead ? named(t("{LEAD}'s team"),"{LEAD}",team.lead) : t("Team"))) : "" /* plant:signin-team-name */
  };
}
/* The two sentences a refusal or a quiet state is told in, [heading, line], by the shell's reason. */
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
      return [t("The sign-in service could not be reached."), t("Nothing changed: this computer is not signed in, and Etiuda works as before.")];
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
          c ? named(t("This desk keeps its catalog and works with it as before, but new editions from the team no longer reach it. To ask for access: {CONTACT}."),"{CONTACT}",c)
            : t("This desk keeps its catalog and works with it as before, but new editions from the team no longer reach it. The organisation's IT department can give access again.")]; }
    case "seat-renew":
      return [t("This account's sign-in needs renewing."), t("This desk keeps its catalog and works with it as before. Signing in again, under Account, brings the team's new editions back.")];
    case "desks":
      return [t("This account is already in use on three computers."), t("Signing out on one of them makes room here, and so does a computer left unused for 30 days; then Try again.")];
    case "waiting": case "full": /* plant:wait-say */
      return p && p.team && p.team.lead
        ? [named(t("{TEAM} has no free seat just now."),"{TEAM}",p.teamName), named(t("The sign-in worked. This computer takes a seat by itself as soon as one is free; nothing is needed here. The team's lead: {LEAD}."),"{LEAD}",p.team.lead)]
        : [t("No seat is free on the organisation's licence just now."), t("The sign-in worked. This computer takes a seat by itself as soon as one is free; nothing is needed here.")];
    case "asklead":
      return [t("The organisation's Etiuda licence seats the people its leads add."),
        signinManaged(v) ? t("This account is signed in, and no team has admitted it yet. Once a lead admits it, the catalog arrives by itself.") /* plant:asklead-line-managed */
          : t("The team's lead invites this account by its email address, and the invitation appears here with one Join; a link from the lead, opened on this computer, does the same.")];
    case "nolicence":
      return [t("No Etiuda licence has a seat for this account."), buyOffered() ? t("The sign-in worked. A seat comes from a team's lead, by an invitation to this account's email address or a link, or from a purchase; another account can be used meanwhile.")
        : t("The sign-in worked. A seat comes from a team's lead, by an invitation to this account's email address or a link; another account can be used meanwhile.")];
    case "offline":
      return [t("The sign-in service cannot be reached just now."), named(t("Etiuda keeps working with the catalog it has. Last checked {WHEN}."),"{WHEN}",signinWhen(v.at))];
    case "lapsed":
      return [t("This desk's seat is due for renewal."), t("It renews by itself the next time the sign-in service answers. Everything on this desk works as before.")];
    case "ask":
      return [t("This computer could not renew its sign-in by itself."), t("Signing in again renews it.")];
    case "signin-preview":
      return [t("Sign-in is not set up yet, so nothing was sent. This is a preview."), ""];
    case "door":
      return [t("This team is no longer offered here, or this computer is already in a team, so nothing was sent."), ""];
    case "signin-keyring":
      return [t("Signing in needs a keyring, and none is open on this computer."), t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda, lets this computer sign in.")];
    case "signin-switch-out":
      return [t("The sign-in service could not be reached."), t("This computer is now signed out of the account it had. Signing in, with either account, works once the sign-in service answers, and nothing on this desk is lost meanwhile.")]; /* plant:switch-out-words */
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
/* No free seat: the service's wait, "waiting", or its refusal, "full"; either way the shell renews quietly until a seat frees. */
function signinNoSeat(v){ return v.refused==="waiting" || v.refused==="full"; } /* plant:no-seat */
/* Refusals whose own heading names the reason a sign-in pressed while signed in failed for. */
const SIGNIN_REASON_SAID=["stale","desks","no-role","signin-notallowed","unreached","signin-unreached","signin-timeout","signin-browser","signin-notassigned","signin-tenant","signin-switch-unmade"];
/* What a signed-in desk is told over its moment, or null: {kind, say, acts, providers}. "pressed", a sign-in the person pressed while
   signed in that failed, which leaves the desk signed in as it was; else a refusal the shell kept from a renewal or Check now. */
function signinTold(v){
  if(!v || !v.signedIn) return null;
  if(v.said==="signin-other") return {kind:"pressed", say:signinSay("signin-other", v), acts:[{act:"choose", label:t("Try again"), solid:true}]}; /* plant:told-other */
  if(FAIL_FIRST.indexOf(v.said)>=0) return {kind:"pressed", say:[t("The new sign-in did not finish."), named(t("This computer stays signed in with the account it had. {REASON}"),"{REASON}",
    SIGNIN_REASON_SAID.indexOf(v.said)>=0 ? signinSay(v.said, v)[0] : "").trim()],
    acts:[{act:"choose", label:ANOTHER_FOR.indexOf(v.said)>=0 && !signinRefusedHere(v.said, v) ? t("Use another account") : t("Try again"), solid:true}]}; /* plant:told-pressed */
  const r=v.refused;
  if(!r || r==="signin" || signinNoSeat(v)) return null; /* plant:told-renewal */
  if(r==="no-role") return {kind:"renewal", say:signinSay("no-role", v), acts:[]}; /* plant:told-no-role */
  if(r==="stale") return {kind:"renewal", say:[t("It renews by itself once this computer's clock is right; the clock is more than five minutes out."), ""], acts:[{act:"check", label:t("Check now")}]}; /* plant:told-stale */
  if(r==="signin-notassigned") return {kind:"renewal", say:signinSay("signin-notassigned", v), acts:[]}; /* plant:told-notassigned */
  if(r==="desks") return {kind:"desks", say:[t("This account is signed in on three computers already."),
    t("A seat holds three computers. Signing out on one of the others frees its place, and this computer checks again by itself.")],
    acts:[{act:"check", label:t("Check now"), solid:true}]};
  return {kind:"renewal", say:[t("The sign-in service did not accept this account's sign-in."),
    t("Signing in again settles it; until then, Etiuda keeps working with the catalog it has.")], acts:[], providers:true};
}
const FAIL_FIRST=["stale","unreached","signin-unreached","signin-timeout","signin-browser","signin-notallowed","desks","no-role","token","signin","signin-refused","signin-token","signin-unbound","signin-state","signin-none","signin-preview","signin-keyring"];
/* Decision 49's own: an account not assigned, a sign-in outside the pinned tenant, and another account on a managed computer. */
FAIL_FIRST.push("signin-notassigned","signin-tenant","signin-other");
/* A switch whose held account was signed out at the service, the service then unreached for the new one, or whose switch signout was not confirmed (shell/main.js, the press). */
FAIL_FIRST.push("signin-switch-out","signin-switch-unmade"); /* plant:switch-unmade-first */
/* The refusals whose way on is another account, where the computer offers one. */
const ANOTHER_FOR=["signin-notallowed","signin-notassigned"];
/* THE DESK'S DOOR, judged through deskWorks() and the view fields B-2b keeps; every painter reads this one value.
   Two facts stay on their nearest fields until the service carries `asked`, marked below. */
function deskDoorState(v){
  if(!v || !Array.isArray(v.offered)) v=signinRead(v);
  const works=deskWorks(v);
  const seat=v.holding, seatOn=seat?seat.on:"";
  const deskEnd=(v.trials&&v.trials.desk)||(seatOn==="trial"&&seat&&seat.ends)||0;
  const studioEnd=(v.trials&&v.trials.studio)||0;
  const ends=seat&&seat.ends?seat.ends:0;
  const team=signinTeam();
  const asked=Array.isArray(v.asked) ? v.asked : [];
  const lead=(seat&&seat.lead)||(team&&team.lead)||(asked.length===1 ? asked[0] : ""); /* plant:door-asked-lead */
  const askedMany=!(seat&&seat.lead) && !(team&&team.lead) && asked.length>1 ? asked.join(", ") : ""; /* plant:door-asked-many */
  const waitingOnLead=!!(v.askLead || signinNoSeat(v) || v.joinWait); /* B-3a feeds this */ /* plant:door-waiting-noseat */
  const orgLicence=!!v.licenceManaged; /* B-3a feeds this */
  const trialOver=seatOn==="trial" || (!seatOn && deskEnd>0); /* plant:door-trial-over */
  /* The ask is read before a stop. A trial with no seat held is read before a stop; a trial seat that has stopped is the stop. */
  const trialOpen=trialOver && !(seatOn && v.stoppedAt>0); /* plant:door-trial-open */
  let day=0;
  if(seatOn==="trial" && deskEnd && v.now){
    const left=Math.round((deskEnd-v.now)/86400000);
    day=Math.max(1, Math.min(14, 14-left));
  }
  let state="none";
  if(works && v.ended>0) state="ended"; /* plant:door-state-ended */
  else if(!works && v.signedIn && v.freed>0) state="freed"; /* plant:door-state-freed */
  else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state="waiting"; /* plant:door-state-waiting */
  else if(!works && v.signedIn && trialOpen && orgLicence) state="trial-over-org";
  else if(!works && v.signedIn && trialOpen) state="trial-over";
  else if(!works && v.signedIn) state="stopped"; /* plant:door-state-stopped */
  else if(works && v.signedIn && seatOn) state="working";
  else if(!works && !v.signedIn && !v.busy && FAIL_FIRST.indexOf(v.said)<0 && v.offered.length && v.registered && !v.online && !signinWaiting(v) && !signinStranded(v)) state="first-offline"; /* plant:door-first-offline */
  else if(!works && !v.signedIn && !v.busy && FAIL_FIRST.indexOf(v.said)<0 && v.offered.length && v.registered && v.online && !signinWaiting(v) && !signinStranded(v)) state="first";
  return {state:state, lead:lead, deskEnd:deskEnd, studioEnd:studioEnd, ended:v.ended||0, until:v.until||0,
    stoppedAt:v.stoppedAt||0, why:seatOn, seatOn:seatOn, ends:ends, day:day, waitingOnLead:waitingOnLead, askedMany:askedMany,
    orgLicence:orgLicence, online:v.online!==false, now:v.now||0};
}
function deskWhySentence(on, lead){
  if(on==="trial") return t("its trial ended");
  if(on==="studio-trial") return t("the Etiuda Studio trial that covered it ended");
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
  if(ds.seatOn==="studio-trial") return named(t("Etiuda Studio's trial · until {STUDIO_END}"),"{STUDIO_END}",day(ds.studioEnd||ds.ends)); /* plant:seat-short-studio */
  if(ds.seatOn==="own") return named(t("Own licence · paid until {ENDS}"),"{ENDS}",day(ds.ends)); /* plant:seat-short-own */
  if(ds.seatOn==="team") return named(t("Team's licence · until {ENDS}"),"{ENDS}",day(ds.ends)); /* plant:seat-short-team */
  return "";
}
/* Heading and line for the state the door, the panel and the Seat row all read. */
function deskDoorLines(ds){
  const lead=ds.lead||"", n=String(ds.day||0), dayAt=(at)=>at?doorDay(at, ds.now):"";
  const desk=dayAt(ds.deskEnd), studio=dayAt(ds.studioEnd);
  const ends=dayAt(ds.ends), ended=dayAt(ds.ended), until=dayAt(ds.until);
  const stopped=dayAt(ds.stoppedAt);
  const fill=(s, map)=>Object.keys(map).reduce((a,k)=>a.split(k).join(map[k]), s);
  if(ds.state==="first" || ds.state==="first-offline") return [t("Etiuda starts with a sign-in."),
    t("Signing in with Microsoft or Google gives this computer a seat: the team's, where this account is already admitted, or else a trial of fourteen days. A lead's invitation then appears here with one Join. Catalogs open once the seat is here.")];
  if(ds.state==="waiting" && ds.askedMany) return [t("The requests to join are waiting."), /* plant:door-asked-head */
    fill(t("Catalogs open here again once one of these leads accepts a request: {LEADS}. Etiuda's own fourteen days ended on {DESK_END}."), {"{LEADS}":ds.askedMany, "{DESK_END}":desk})];
  if(ds.state==="waiting") return [t("The request to join is waiting."),
    lead ? fill(t("Catalogs open here again once {LEAD}, the team's lead, accepts it. Etiuda's own fourteen days ended on {DESK_END}."), {"{LEAD}":lead, "{DESK_END}":desk})
      : fill(t("Catalogs open here again once the team's lead accepts it. Etiuda's own fourteen days ended on {DESK_END}."), {"{DESK_END}":desk})];
  if(ds.state==="trial-over-org") return [t("Etiuda's trial has ended."),
    fill(t("It ended on {DESK_END}. This account's organisation holds an Etiuda licence, so a team's lead can admit this account; buying a licence opens the catalogs again too."), {"{DESK_END}":desk})];
  if(ds.state==="trial-over") return [t("Etiuda's trial has ended."),
    fill(t("It ended on {DESK_END}. Buying a licence opens the catalogs again."), {"{DESK_END}":desk})];
  if(ds.state==="ended") return [fill(t("This account's seat ended on {ENDED}."), {"{ENDED}":ended}),
    fill(t("Etiuda keeps working on this computer until {DATE}, when its last confirmation runs out, and then stops. A purchase, or a team's lead admitting this account, brings the seat back."), {"{DATE}":until})];
  if(ds.state==="freed") return [t("This account's seat on the team has been taken back."), /* plant:door-lines-freed */
    t("A lead can bring it back with a new invitation to this account's email address: after signing in again, it appears here with one Join. Nothing on this computer is lost meanwhile.")];
  if(ds.state==="stopped") return [t("Etiuda has stopped on this computer."),
    fill(t("It stopped on {DATE}: {WHY}. Signing in with an account that has a seat, a purchase, or a team's lead admitting this account starts it again."),
      {"{DATE}":stopped, "{WHY}":deskWhySentence(ds.why, lead)})];
  /* The family seats carry no heading: the Seat row's label and the panel's foot say it in the short form (deskSeatShort). */
  if(ds.state==="working" && ds.seatOn==="studio-trial"){
    return ["", desk ? fill(t("Etiuda's own fourteen days ended on {DESK_END}. The Etiuda Studio trial on this account began later and covers Etiuda too."), {"{DESK_END}":desk})
      : t("The Etiuda Studio trial on this account covers Etiuda too.")];
  }
  if(ds.state==="working" && ds.seatOn==="own") return ["", t("This account's own licence, on up to three computers.")];
  if(ds.state==="working" && ds.seatOn==="team"){
    const team=signinTeam(), teamName=team ? team.name : ""; /* plant:seat-team-name */
    return ["", teamName ? fill(t("A seat on the team {TEAM}; it renews by itself."), {"{TEAM}":teamName})
      : t("A seat on a team; it renews by itself.")];
  }
  if(ds.state==="working" && ds.seatOn==="org") return [t("This account has a seat on its organisation's licence."),
    fill(t("It renews by itself; the licence runs until {ENDS}."), {"{ENDS}":ends})];
  if(ds.state==="working" && ds.waitingOnLead && ds.askedMany) return ["",
    fill(t("Day {N} of 14. Etiuda works meanwhile; the requests to join wait for one of these leads: {LEADS}."), {"{N}":n, "{LEADS}":ds.askedMany})];
  if(ds.state==="working" && ds.waitingOnLead) return ["",
    lead ? fill(t("Day {N} of 14. The request to join waits for {LEAD}, and Etiuda works meanwhile."), {"{N}":n, "{LEAD}":lead})
      : fill(t("Day {N} of 14. The request to join waits for the team's lead, and Etiuda works meanwhile."), {"{N}":n})];
  if(ds.state==="working") return ["",
    fill(t("Etiuda's own trial, day {N} of 14, on up to three computers."), {"{N}":n})];
  return ["", ""];
}
function doorBandState(v){
  const ds=deskDoorState(v);
  if(ds.state!=="ended") return {shown:false, dot:false, text:"", tip:""}; /* plant:door-band-ended */
  const ended=doorDay(ds.ended, ds.now), until=doorDay(ds.until, ds.now);
  return {shown:true, dot:true,
    text:named(named(t("Seat ended {ENDED} · Etiuda stops {DATE}"),"{ENDED}",ended),"{DATE}",until),
    tip:named(t("This account's seat has ended; Etiuda stops on {DATE}."),"{DATE}",until)};
}
/* CHECK NOW ANSWERS where it is pressed: its own label reads Checking while the shell asks and Checked for a moment after, so a press
   that finds nothing new still shows it was heard. The label alone changes; the act and the button stay. */
let signinCheckState="", signinCheckTimer=0;
const SIGNIN_CHECK_SHOWN_MS=700, SIGNIN_CHECKED_MS=4000;
function signinCheckWords(act, label){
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
function doorPress(label, solid, act){
  const buy=act==="buy"?' data-e-open="buy"':'';
  return '<button type="button" class="btn'+(solid?" primary":"")+'" data-signin-act="'+esc(act)+'"'+buy+'>'+esc(signinCheckWords(act, label))+'</button>';
}
function doorTextPress(label, act){
  return '<button type="button" class="door-text" data-signin-act="'+esc(act)+'">'+esc(signinCheckWords(act, label))+'</button>';
}
function doorScreen(leftBody, rightInner, foot){
  return '<div class="fs-grid"><div class="fs-left"><div class="fs-left-in"><div class="fs-body">'
    +firstSigninMarkHtml()+leftBody+'</div>'+(foot||"")+'</div></div>'
    +'<div class="fs-right"><div class="fs-right-in">'+rightInner+'</div></div></div>';
}
/* A plain browser build has no desk: the door says so, with the way out held inert (there is no host to save through). */
function doorBrowserHtml(){
  return doorScreen('<h1 id="fsHeading">'+esc(t("Etiuda works in its desktop app."))+'</h1><p class="fs-lede">'+esc(t("In a browser, no catalog opens."))+'</p>',
    '<div class="door-out"><button type="button" class="btn" data-door-save disabled>'+esc(t("Save your own work as files…"))+'</button></div>', "");
}
function doorBare(heading, line){
  return doorScreen('<h1 id="fsHeading">'+esc(heading)+'</h1><p class="fs-lede">'+esc(line)+'</p>', "", "");
}
/* THE DOOR'S LEFT COLUMN: the heading and one line in ink. At a first sign-in the rule follows, then the press that opens what
   signing in does in place (doorMoreOpen, kept across repaints); a later run says its moment in the line and has neither. */
let doorMoreOpen=false;
const DOOR_COMPUTERS_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2.5" y="5" width="12" height="8.5" rx="1.2"/><path d="M6 17h5M8.5 13.5V17"/><rect x="16.5" y="8" width="5" height="10" rx="1"/></svg>';
const DOOR_MORE_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 10l5 5 5-5"/></svg>';
const DOOR_LESS_GLYPH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 14l5-5 5 5"/></svg>';
/* A managed computer has no trial, no owner and no invitation with one Join, so its list says what holds there. */
function doorPoints(v){
  if(signinManaged(v)) return [t("The sign-in is checked at etiuda.dev, and there is no licence key to keep."),
    t("Leads and IT's Etiuda administrator see your name and work address; with no role or team, they go 30 days after your last sign-in."),
    t("Your organisation holds the licence, and its IT decides who uses Etiuda by assigning an Etiuda role; there is nothing to buy and no trial."),
    t("The licence goes with the account to any computer it signs in on, up to three; all its shared computers together count as one. Signing out on one frees its place.")];
  return [t("The sign-in is checked at etiuda.dev, and there is no licence key to keep."),
    t("The leads and administrator of the licence see the account's name and email address."),
    t("Where no licence holds the account, signing in starts a fourteen-day trial, and catalogs open at once."),
    t("A lead's invitation appears here with one Join; if the account is already on a team, its catalog arrives by itself."),
    t("The licence goes with the account to any computer it signs in on, up to three. Signing out on one frees its place.")];
}
function doorMoreLabel(open){ return esc(open ? t("Show less") : t("What signing in does"))+(open ? DOOR_LESS_GLYPH : DOOR_MORE_GLYPH); }
function doorLeftFirst(v){
  const managed=signinManaged(v), open=doorMoreOpen;
  return '<h1 id="fsHeading">'+esc(t("Sign in to Etiuda"))+'</h1>'
    +'<p class="fs-lede">'+esc(managed ? t("Sign in with your work Microsoft account; your organisation's IT decides who uses Etiuda here.")
      : t("Sign in with a work or personal account: it brings the licence the account holds, or else starts a fourteen-day trial."))+'</p>' /* plant:door-line-managed */
    +'<p class="dz-rule">'+DOOR_COMPUTERS_GLYPH+'<span>'+esc(managed ? t("One person, on up to three computers; all their shared computers together count as one.")
      : t("One person, on up to three computers."))+'</span></p>'
    +'<button type="button" class="dz-more" data-door-more aria-expanded="'+(open?"true":"false")+'" aria-controls="fsMore">'+doorMoreLabel(open)+'</button>'
    +'<ul class="dz-full" id="fsMore"'+(open?'':' hidden')+'>'+doorPoints(v).map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>';
}
function doorLeftLater(line){
  return '<h1 id="fsHeading">'+esc(t("Sign in to Etiuda"))+'</h1>'+(line ? '<p class="fs-lede">'+esc(line)+'</p>' : "");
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
    +(v.keeps===false ? '<p class="sgn-cap" data-door-keeps>'+esc(t("This computer cannot keep a sign-in, so Etiuda asks for one again when the seat renews, at most every thirty days."))+'</p>' : ""); /* plant:door-keeps-line */
}
const DOOR_OFF_GLYPH='<svg class="door-off-glyph" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false"><path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16.1a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/><path d="M3 3l18 18"/></svg>';
function doorNoteHtml(text, glyph){
  return '<div class="door-off">'+(glyph||"")+'<span>'+esc(text)+'</span></div>';
}
/* The provider whose sign-in the person last pressed in this run, for the refusal that names it. */
let signinTried="";
/* The refusals signinSay has no words of its own for. */
const DOOR_GENERAL=["token","signin","signin-refused","signin-token","signin-unbound","signin-state","signin-none"];
/* A refusal, the service not reached or the clock out, said in one sentence above the providers' buttons, which are the way to try again.
   A reason with words of its own keeps them; the general one names the provider pressed. */
function doorRefusedLine(v){
  const r=v.said;
  if(r==="stale") return t("This computer's clock is more than five minutes out. Set it right, then try again."); /* plant:door-clock-line */
  if(r==="unreached" || r==="signin-unreached" || r==="signin-timeout" || r==="signin-browser") return t("The sign-in service could not be reached, so nothing changed."); /* plant:door-unreached-line */
  if(r==="no-role" || (r==="signin-notassigned" && signinManaged(v))){ /* plant:door-no-role-line */
    const c=v.managed ? v.managed.contact : "";
    return t("Your organisation has not assigned this account an Etiuda role, so it cannot sign in here.")+" "
      +(c ? named(t("To ask for access: {CONTACT}."),"{CONTACT}",c) : t("Your IT department can assign one."));
  }
  if(DOOR_GENERAL.indexOf(r)>=0 && SIGNIN_NAMES[signinTried]) return named(t("{PROVIDER} did not sign this account in, so nothing changed."),"{PROVIDER}",SIGNIN_NAMES[signinTried]); /* plant:door-general-line */
  const s=signinSay(r, v);
  return [s[0], s[1]].filter(Boolean).join(" ");
}
/* The first sign-in's moments, as the shell's view tells them: the choice, the browser awaited, a refusal, no network, machine policy not yet
   read and a profile that kept no key. The left column stands the same through all but the last two, which say their moment in its line. */
function doorFirstHtml(v, ds){
  const offline=ds.state==="first-offline" || !ds.online;
  if(signinWaiting(v)){ const s=signinWaitingWords(); return doorScreen(doorLeftLater(s[1]), doorNoteHtml(s[0]), ""); }
  if(signinStranded(v)){ const s=signinStrandedWords(v); return doorScreen(doorLeftLater(s[1]), doorNoteHtml(s[0]), ""); }
  let right="";
  if(v.busy){
    right='<h2 class="fs-rh">'+esc(t("Finish signing in in the browser"))+'</h2>'
      +'<p class="sgn-cap">'+esc(t("Etiuda carries on here by itself once the account is chosen."))+'</p>'+signinPreviewHtml(v)
      +'<ol class="fs-steps">'+[t("The browser opens the sign-in page."), t("The account is chosen there."), t("Etiuda carries on here.")]
        .map((s,i)=>'<li><span class="fs-step-n" aria-hidden="true">'+(i+1)+'</span><span>'+esc(s)+'</span></li>').join("")+'</ol>'
      +'<div class="sgn-acts door-acts">'+(v.link ? doorPress(t("Open the browser again"), false, "again") : "")+doorPress(t("Cancel"), false, "stop")+'</div>'
      +(v.link ? '<div class="fs-skip">'+signinLinkHtml(v.link)+'</div>' : "");
  }else if(FAIL_FIRST.indexOf(v.said)>=0){
    right=doorNoteHtml(doorRefusedLine(v))+signinPreviewHtml(v)+doorProvidersHtml(v); /* plant:door-refused-providers */
  }else if(offline){
    right=doorNoteHtml(t("Signing in needs an internet connection. The buttons appear here by themselves once this computer is online."), DOOR_OFF_GLYPH); /* plant:door-off-glyph */
  }else{
    right=signinPreviewHtml(v)+doorProvidersHtml(v);
  }
  return doorScreen(doorLeftFirst(v), right, "");
}
/* Whether the shell names an order page (shell/main.js buyAddress); none is set in a build without one, and then Buy is drawn nowhere. */
function buyOffered(){
  const h=eHost();
  try{ const s=h && typeof h.buyState==="function" ? h.buyState() : null; return !!(s && s.offer===true); }catch(e){ return false; }
}
/* A later run's one line: the moment the desk stopped in, said from what it kept. */
function doorLaterLine(v, ds){
  const day=at=>at ? doorDay(at, ds.now) : "";
  if(signinNoSeat(v) && (signinManaged(v) || v.licenceManaged)) /* plant:door-managed-full */
    return t("The sign-in worked, but your organisation's licence has no free place right now. This account comes in by itself as soon as one is free; nothing is needed here.");
  if(ds.state==="stopped" && ds.why==="own") return named(t("The licence for this account ended on {DATE}. A purchase or a lead's invitation brings Etiuda back."),"{DATE}",day(ds.stoppedAt)); /* plant:door-licence-ended */
  if(ds.state==="stopped") return named(named(t("Etiuda stopped on {DATE}: {WHY}. A licence, a purchase or a lead's invitation starts it again."),"{DATE}",day(ds.stoppedAt)),"{WHY}",deskWhySentence(ds.why, ds.lead)); /* plant:door-stopped-line */
  const pair=deskDoorLines(ds);
  return [pair[0], pair[1]].filter(Boolean).join(" ");
}
function doorLaterHtml(v, ds){
  const managedFull=signinNoSeat(v) && (signinManaged(v) || v.licenceManaged);
  const checkFilled=ds.state==="waiting";
  /* A freed seat holds no refresh token, so Check now would ask nothing, and the note's promise of it would not hold: only a sign-in. */
  const freed=ds.state==="freed";
  let acts="";
  if(managedFull) acts=doorPress(t("Check now"), true, "check");
  else{
    if(checkFilled) acts+=doorPress(t("Check now"), true, "check");
    if(buyOffered()) acts+=doorPress(t("Buy a licence"), !checkFilled, "buy"); /* plant:door-buy-order */
    if(!checkFilled && !freed) acts+=doorPress(t("Check now"), !buyOffered(), "check"); /* plant:door-freed-nocheck */
  }
  /* Where no order page is set the person with no seat is told what brings one (the copywriter's words, 22 November 2026). */
  const note=buyOffered() || managedFull || freed ? "" : '<p class="sgn-cap door-nobuy">'+esc(t("Buying is not available in this build of Etiuda. A seat comes from a team's lead: the lead's invitation appears here with one Join, and Check now looks for it again."))+'</p>'; /* plant:door-nobuy-line */
  const quiet=managedFull ? [] : [doorTextPress(freed ? t("Sign in again") : t("Use another account"), "another"), doorTextPress(t("Sign out"), "out")]; /* plant:door-freed-again */
  const out=ds.state!=="waiting" && !managedFull;
  const wayOut=out ? '<div class="door-out"><button type="button" class="btn" data-door-save>'+esc(t("Save your own work as files…"))+'</button><p class="sgn-cap">'+esc(t("What this account made here can still be saved as files, in a folder of your choice: its own cards, its edits to a catalog's cards, and the flags it raised. Catalogs themselves are not saved."))+'</p></div>' : "";
  const p=signinParts(v), address=accountAddress();
  /* Who is signed in: the name, and under it the address where the sign-in brought one. */
  const right=signinIdentHtml({initial:p.initial, picture:p.picture, name:p.name, sub:address||p.sub, off:p.off})
    +(v.invited && v.invited.length ? signinInvitedHtml(v.invited, signinJoinRefused) : signinJoinRefused ? signinJoinRefusedHtml() : "")
    +'<div class="sgn-acts door-acts">'+acts+'</div>'+note+(quiet.length ? '<div class="door-quiet">'+quiet.join("")+'</div>' : "")+wayOut;
  return doorScreen(doorLeftLater(doorLaterLine(v, ds)), right, "");
}
/* The full screen for the state `v` is told, or for sentences (b) and (c) when opts.doorKind says so. "" when nothing stands. A signed-in
   moment the door's own states do not draw (a renewal's refusal, an ask, a seat taken back) is the panel's content, its sentence the line. */
function firstSigninHtml(v, opts){
  const o=opts && typeof opts==="object" ? opts : {};
  if(o.doorKind==="no-signin") return doorBare(t("This build of Etiuda cannot sign in."),
    t("It was made without a way to sign in, so no catalog opens here."));
  if(o.doorKind==="browser") return doorBare(t("Etiuda works in its desktop app."), t("In a browser, no catalog opens."));
  if(!v) return "";
  const ds=deskDoorState(v);
  if(ds.state==="waiting" || ds.state==="trial-over-org" || ds.state==="trial-over" || ds.state==="stopped" || ds.state==="freed") return doorLaterHtml(v, ds); /* plant:door-later-freed */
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
  if(d && v.signedIn && signinDoorRefused){ d.say=signinSay("door", v); d.calm=false; }
  if(d && v.preview && v.said!=="signin-preview") d.preview=t("Preview only.")+" "+t("Sign-in is not set up yet, so nothing here is sent.");
  return d;
}
function signinDoorOf(v){
  if(!signinShown(v)) return null;
  const p=signinParts(v), acct={act:"account", label:t("Account settings")};
  const ident={initial:p.initial, picture:p.picture, name:p.name, sub:p.sub, off:p.off};
  if(signinWaiting(v)) return {moment:"policy-waiting", say:signinWaitingWords()}; /* plant:door-waiting */
  if(signinStranded(v)) return {moment:"stranded", say:signinStrandedWords(v)};
  if(v.busy) return {moment:"waiting", heading:t("Finish signing in in the browser"),
    line:named(t("The browser has opened {PROVIDER}'s sign-in page. Etiuda waits here and carries on by itself when you come back."),"{PROVIDER}",SIGNIN_NAMES[v.busy]),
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
    return {moment:"before", heading:t("Sign in to Etiuda"),
      line:t("Your seat belongs to your account, so it comes with you to any computer you sign in on, up to three."),
      providers:v.offered, cap:signinCapHolds(v) ? t("Microsoft: a work, school or personal account. Google: a Workspace or personal account.") : "", privacy:t("This desk signs in with a Microsoft or Google account to hold its seat, and has the sign-in checked at etiuda.dev. The licence service keeps the account's name and address, and shows them only to the leads and administrator of the licence it asks to join."),
      foot:""};
  }
  const told=signinTold(v), toldDoor=()=>({moment:told.kind, ident, say:told.say, providers:told.providers ? v.offered : undefined, acts:told.acts.concat([acct])});
  if(told && told.kind==="pressed") return toldDoor();
  /* This account's seat taken back: said as the door says it, with the providers to sign in again. */
  if(v.freed>0 && deskDoorState(v).state==="freed"){ const fp=deskDoorLines(deskDoorState(v)); return {moment:"freed", ident, heading:fp[0], line:fp[1], providers:v.offered, acts:[acct]}; } /* plant:freed-moment */
  /* The relay refused this desk's seat: what that means to the person, never a fault of the team or its lead. */
  if(v.relaySeat) return {moment:"relayseat", ident, say:signinSay(v.relaySeat==="removed" ? "seat-removed" : "seat-renew", v), /* plant:relay-seat-moment */
    providers:v.relaySeat==="renew" ? v.offered : undefined, acts:[acct]};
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
      nobuy:buyOffered() ? "" : t("Buying is not available in this build of Etiuda. A seat comes from a team's lead: the lead's invitation appears here with one Join, and Check now looks for it again."), /* plant:panel-nobuy-line */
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
    own:signinManaged(v)?null:v.seat==="held" && v.trialUntil ? signinOwnTrialWords(v, ds) : null}; /* plant:asklead-trial-managed */
  /* No certificate: the service found no licence with a seat for this account. */
  if(v.seat==="none" || !v.seat) return {moment:"nolicence", ident, say:signinSay("nolicence", v),
    acts:[{act:"check", label:t("Check now"), solid:true}, acct]};
  /* A managed computer's seat, as the product designer drew it: who decides, and the seat with when it was last checked; no code and no button. */
  if(signinManaged(v) && v.reached && v.seat==="held" && !(!p.team && v.doors.length)) return {moment:"managed", ident, /* plant:door-managed */
    say:[t("Managed by your organisation."), t("Your organisation gave this account its seat on this desk. Its IT department decides who uses Etiuda here, and with which account.")],
    foot:named(t("Seat held · checked {WHEN}"),"{WHEN}",signinWhen(v.at))};
  /* A team on the relay under this licence: one press asks to join it, and its lead's Studio lets a person it knows in. */
  if(!p.team && v.seat==="held" && v.doors.length) return {moment:"doors", ident, heading:t("A team on this licence"),
    line:t("This licence has a team on the relay. If the team's lead has admitted this account before, asking to join lets this computer in once the lead's Studio sees the request; otherwise the lead can send an invitation."),
    doors:v.doors, acts:[acct]};
  /* A desk-only licence has no lead to wait for, so it is not told to wait for one. */
  if(!p.team && v.reached && v.seat==="held") return {moment:"noteam", ident, heading:v.deskOnly ? t("Working without a team") : t("Signed in. No team yet"),
    line:v.deskOnly ? t("This computer has its seat, and Etiuda works with its own catalog. Nothing else is needed.") /* plant:panel-desk-only */
      : t("No team has admitted this account yet. A lead can invite it by its email address or send a link; the invitation then appears here with one Join."),
    acts:[{act:"check", label:t("Check now")}, acct]};
  const out={moment:"signed", ident, team:p.team ? p.teamName+(p.team.lead ? " · "+named(t("Led by {LEAD}"),"{LEAD}",p.team.lead) : "") : t("No team yet"), acts:[acct]};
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
function signinCopyHtml(act){
  return '<button type="button" class="btn sgn-copy" data-signin-act="'+esc(act)+'"><span>'+esc(t("Copy"))+'</span><span>'+esc(t("Copied"))+'</span></button>';
}
/* THE JOIN ROWS (board 1017): each waiting invitation, who invites and to which team, with one Join naming its place; under them the
   refusal's one line where the last Join was refused. In the row's own form, as the doors are drawn. */
function signinInvitedHtml(invited, refused){
  return (invited||[]).map(x=>'<div class="sgn-code sgn-invite" data-signin-invite-row><span>'+esc(signinInvitedLine(x))+'</span>'
    +'<button type="button" class="btn primary" data-signin-act="join" data-signin-invite="'+esc(String(x.n))+'">'+esc(t("Join"))+'</button></div>').join("")
    +(refused ? signinJoinRefusedHtml() : "");
}
function signinInvitedLine(x){
  /* A lead with no name has the line's own nameless form; nothing stands in for the name. */
  const line=named(x.lead ? named(t("{LEAD} invites this account to join {TEAM}."),"{LEAD}",x.lead) : t("This account is invited to join {TEAM} by its lead."),"{TEAM}",x.team||t("Team")); /* plant:invite-nameless */
  return x.until ? line+" "+named(t("Open until {DATE}."),"{DATE}",doorDay(x.until, Date.now())) : line;
}
/* `kind` the shell's refusal, "stale" where the service refused the request's time; the invitation then stays for another Join. */
function signinJoinRefusedHtml(kind){
  const k=typeof kind==="string" ? kind : signinJoinRefused;
  if(k==="stale") return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("This computer's clock is more than five minutes out, so the sign-in service did not take the request.")+" "+t("Nothing changed. Once the clock is right, try again."))+'</p>'; /* plant:join-stale-said */
  return '<p class="sgn-cap sgn-join-no" role="status">'+esc(t("The invitation could not be taken, so nothing has changed. The team's lead can send a new one."))+'</p>';
}
/* The request a Join left waiting for the lead's confirm: the drawn head, and the line naming the provider and the lead. */
function signinJoinWaitWords(v){
  const hasName=!!v.joinWait && v.joinWait!=="-"; /* plant:wait-nameless */
  return [t("The request to join is waiting."), named(named(hasName ? t("{PROVIDER} does not vouch for this account's address, so {LEAD}, the team's lead, confirms it next; this computer then takes its seat by itself. Nothing is needed here meanwhile.")
    : t("{PROVIDER} does not vouch for this account's address, so the team's lead confirms it next; this computer then takes its seat by itself. Nothing is needed here meanwhile."),
    "{PROVIDER}",SIGNIN_NAMES[v.signedIn]||""),"{LEAD}",v.joinWait)];
}
/* Whether the seat a Join waited for is here: a team's, the organisation's or the person's own licence. */
function signinSeatTaken(ds){ return ds.state==="working" && (ds.seatOn==="team" || ds.seatOn==="org" || ds.seatOn==="own"); }
/* The doors offered, one row each in the code's own row: the relay's host, the lead's print, and Ask to join. */
function signinDoorsHtml(doors){
  return doors.map(d=>'<div class="sgn-code" data-signin-door-row><span class="k">'+esc(d.host)+'</span><code>'+esc(d.print)+'</code>'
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
function signinLinkHtml(link){
  if(!link) return "";
  return '<div class="sgn-link" data-signin-link><p class="sgn-cap"><b>'+esc(t("Browser did not open?"))+'</b> <span>'
    +esc(t("Paste this link into a browser on this computer."))+'</span></p><div class="sgn-link-row"><input type="text" class="sgn-link-f" readonly'
    +' spellcheck="false" autocomplete="off" aria-label="'+esc(t("Paste this link into a browser on this computer."))+'" value="'+esc(link)+'">'
    +signinCopyHtml("copylink")+'</div></div>';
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
  if(d.say) h+='<p class="sgn-say'+(d.calm?' calm':'')+'"><b>'+esc(d.say[0])+'</b><span>'+esc(d.say[1])+'</span></p>';
  if(d.invited && d.invited.length) h+=signinInvitedHtml(d.invited, d.joinSaid); /* plant:panel-invited */
  else if(d.joinSaid) h+=signinJoinRefusedHtml();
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
  if(signinV.invited.length){ inviteShut=inviteKey(signinV); if(inviteClose) inviteClose(); }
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
/* The view changed: the button, the open panel, and Settings where it is open. The panel opens by itself only when a sign-in's
   answer comes back, never at start. */
function signinChanged(v, answered){
  const wasWorking=signinHasView && deskWorks();
  signinV=signinRead(v);
  signinHasView=true;
  paintSigninButton();
  if(firstSigninOpen || firstSigninPending){
    if(!deskWorks()){ if(firstSigninOpen) paintFirstSignin(); signinTell(); return; } /* plant:door-close-works */
    closeFirstSignin(); signinTell(); return;
  }
  if(wasWorking && !deskWorks()){
    try{ eDeskFlush(); }catch(e){} /* plant:stop-flush */
    try{ const h=eHost(); if(h && typeof h.closePicker==="function") h.closePicker(); }catch(e){}
    if(signinOpen) closeSigninPanel(false);
    openFirstSignin(); /* plant:stop-raise-door */
    signinTell(); return;
  }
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
      fromSel:onDoor ? '#firstSignin [data-signin-act="join"][data-signin-invite="'+n+'"]' : "",
      onJoin:k=>signinJoinYes(k).then(r=>{ if(inBub && r && r.refused) openSigninPanel(); return r; })}); /* plant:join-confirm-first */
    return Promise.resolve(null);
  }
  if(act==="choose"){ signinChoosing=true; signinV=Object.assign({}, signinV, {said:""}); paintSigninPanel(); if(firstSigninOpen) paintFirstSignin(); signinTell(); return; }
  if(act==="stop"){ signinCall("signinStop"); return; }
  if(act==="again"){ signinCall("signinAgain"); return; }
  if(act==="check"){ signinCheckPress(); return; }
  if(act==="out"){ signinCall("signinOut").then(v=>{ if(v) signinChanged(v, false); }); return; }
  if(act==="door"){
    const n=Number(btn && btn.getAttribute ? btn.getAttribute("data-signin-door") : NaN);
    if(!Number.isInteger(n)) return;
    return signinCall("signinDoor", n).then(r=>{ signinDoorRefused=!!(r && r.refused==="door"); signinChanged(signinNow(), false); });
  }
  if(act==="another"){ signinChoosing=true; signinTell(); return; }
  if(act==="keep"){ signinChoosing=false; signinTell(); }
}
/* The confirm's Join on invitation `n`: the shell's Join, its refusal said under the rows until the next act. */
function signinJoinYes(n){
  signinJoinRefused=false;
  return signinCall("signinJoin", n).then(r=>{ signinJoinRefused=r && r.refused ? String(r.refused) : false; signinChanged(signinNow(), false); return r; }); /* plant:join-act */
}
/* A provider's button, anywhere: the preload has already named the trusted click; the shell runs the rest. The answer opens the
   header's panel only for a press made there: one made in Account (`here` "account") is answered in Account alone. */
function signinStart(id, here){
  signinChoosing=false;
  signinTried=String(id||"");
  signinCall("signIn", id).then(v=>{ if(v) signinChanged(v, here!=="account"); });
}
function signinChoosingNow(){ return signinChoosing; }
function signinJoinRefusedNow(){ return signinJoinRefused; }
/* THE INVITATIONS ASKED FROM THE ACCOUNT BUTTON (board 1017): a blue bubble hung from it while invitations wait and the panel is shut,
   one row each with its Join, the refusal's line under them; Not now leaves these invitations to the panel and Account for this run. */
let inviteShut="", inviteClose=null;
function inviteKey(v){ return JSON.stringify((v.invited||[]).map(x=>[x.n, x.lead, x.team])); }
function syncInviteAsk(){
  if(typeof document==="undefined" || typeof document.createElement!=="function") return;
  const v=signinV, btn=$("#signinBtn");
  const want=v.signedIn && ((v.invited.length && inviteKey(v)!==inviteShut) || (signinJoinRefused && !!inviteClose)) && !signinOpen
    && !firstSigninOpen && !!btn && btn.getClientRects().length>0 && !document.getElementById("eSyncWhose");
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
  el.innerHTML='<h3 id="eInviteAskT">'+esc(t("Invitation"))+'</h3>'+signinInvitedHtml(v.invited, signinJoinRefused)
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
const SYNC_LINES=["on","off","ending","marking","ungiven","ungiven-held","org-off","unavailable","anew","first","checking","unconnected","resuming","signin-refused","again","spent","refused","lapsed","paused","conflict","full","noseat","ask","removed"];
function syncRead(v){
  const o=v && typeof v==="object" ? v : {};
  if(o.shown!==true || SYNC_LINES.indexOf(o.line)<0) return {shown:false, line:"", on:false, held:false, why:"", since:0, say:"", askNow:false, at:0};
  return {shown:true, line:o.line, on:o.on===true, held:o.held===true, why:typeof o.why==="string" ? o.why.slice(0,40) : "",
    since:Number.isFinite(o.since) && o.since>0 ? o.since : 0, say:typeof o.say==="string" ? o.say.slice(0,40) : "", askNow:o.askNow===true,
    at:Number.isFinite(o.at) && o.at>0 ? o.at : 0};
}
function syncNow(){
  const h=eHost();
  if(!h || typeof h.storeState!=="function") return syncRead(null);
  try{ return syncRead(h.storeState()); }catch(e){ return syncRead(null); }
}
/* The reason a folder could not be reached that the person cannot mend, in the copywriter's words. "no-drive" is OneDrive missing on
   Microsoft and Drive switched off on Google; "app" Drive not yet switched on for Etiuda itself; "consent" the organisation's refusal; "" a system that seals nothing for real. A folder
   consent never given is the row's "ungiven"; a reason not named here is read as the provider's refusal, retried at each renewal. */
function syncWhyWords(why, provider){
  if(why==="no-drive") return provider==="google" ? t("your organisation has switched off Google Drive for it") : t("the account has no OneDrive");
  if(why==="app") return t("Google Drive is not yet switched on for Etiuda"); /* Google's alone: store.cjs driveWhy */
  if(why==="full") return t("the account's storage is full");
  if(why==="consent") return t("your organisation has not allowed it; its IT department decides");
  if(why==="") return t("this computer cannot keep it locked for this Windows account");
  return t("the account's provider turned down Etiuda's request; it tries again each time Etiuda opens, and about once a day while it stays open");
}
/* Why the ended mark of Off everywhere was not written to the person's folder (the copywriter's section 16). */
function syncMarkWords(why, provider){
  if(why==="refused") return t("the account's folder refused the change");
  if(why==="failed") return t("the change could not be written to the account's folder");
  return named(t("your {PROVIDER} account is not signed in here or could not be reached"),"{PROVIDER}",SIGNIN_NAMES[provider]||"Microsoft");
}
/* The row's line, beside the feature's name; "alone", the bubble's, which names it. */
function syncUnavailable(why, provider, alone){
  /* Etiuda's own side, not the account's: said without "on this account". */
  if(why==="app") return named(alone ? t("Sync across computers is not available yet: {REASON}. Everything works on this computer as before, and Etiuda tries again each time it opens, and about once a day while it stays open.")
    : t("Not available yet: {REASON}. Everything works on this computer as before, and Etiuda tries again each time it opens, and about once a day while it stays open."),"{REASON}",syncWhyWords(why, provider));
  return named(alone ? t("Sync across computers is not available on this account: {REASON}. Everything works on this computer as before.")
    : t("Not available on this account: {REASON}. Everything works on this computer as before."),"{REASON}",syncWhyWords(why, provider));
}
/* Taken off the account's list by the relay: "cap" (64 at most, this one longest without use) or "other" (another computer of the account). */
function syncRemovedWords(why){
  return why==="cap" ? t("This computer no longer syncs: this account syncs at most 64 computers, and this one had gone longest without use. What it already holds stays readable here. Turning sync on here again brings it back, though another computer may then stop syncing the same way.")
    : t("This computer no longer syncs: sync was turned off for it on another of this account's computers. What it already holds stays readable here. Turning sync on here again brings it back.");
}
function syncDate(at){
  return new Date(at).toLocaleDateString(uiLang()==="pl" ? "pl-PL" : "en-GB",{day:"numeric", month:"long"});
}
/* A passing failure's reason, which side was not reached, in words the person can check (the copywriter's section 15). */
function syncPassingWords(why, provider, refused){
  if(why==="stale") return t("this computer's clock is more than five minutes out"); /* plant:sync-stale */
  if(refused) return t("our service turned down this computer's last request");
  if(why==="offline") return named(t("this computer cannot reach the {PROVIDER} account"),"{PROVIDER}",SIGNIN_NAMES[provider]||"Microsoft");
  if(why==="rate") return t("our service is busy");
  return t("this computer cannot reach our service");
}
function syncPassing(s, provider){
  const frame=s.line==="spent" || s.line==="refused" ? t("Not syncing: {REASON}. Sync tries again each time Etiuda opens, and about once a day while it stays open; nothing on this computer is lost.")
    : s.at ? named(t("Not syncing just now: {REASON}. Sync tries again at {TIME}, and nothing on this computer is lost."),"{TIME}",
      new Date(s.at).toLocaleTimeString(uiLang()==="pl" ? "pl-PL" : "en-GB",{hour:"2-digit", minute:"2-digit"}))
    : t("Not syncing just now: {REASON}. Sync tries again by itself, and nothing on this computer is lost.");
  return named(frame,"{REASON}",syncPassingWords(s.why, provider, s.line==="refused"));
}
/* The row's small line for view `s`, the person signed in with `provider`. */
function syncLine(s, provider){
  if(s.line==="org-off") return t("Your organisation has not turned this on.");
  if(s.line==="off") return t("Only on this computer.");
  if(s.line==="ending") return t("Off everywhere. The synced copy is deleted as soon as this computer reaches our service.");
  if(s.line==="marking") return named(t("Off on this computer, but not yet everywhere: {CAUSE}, so your other computers have not been told. Etiuda tries again by itself."),"{CAUSE}",syncMarkWords(s.why, provider));
  if(s.line==="ungiven") return named(t("Off. Turning it on asks {PROVIDER} to let Etiuda use its folder in this account."),"{PROVIDER}",SIGNIN_NAMES[provider]||"Microsoft");
  if(s.line==="ungiven-held") return named(t("Your organisation has turned this on, and {PROVIDER} has not yet let Etiuda use its folder in this account."),"{PROVIDER}",SIGNIN_NAMES[provider]||"Microsoft");
  if(s.line==="unavailable") return syncUnavailable(s.why, provider);
  if(s.line==="anew") return t("Turned off everywhere from another computer. Your organisation keeps sync on for this computer, so a new synced copy starts from what is on it.");
  if(s.line==="first") return t("Connecting for the first time.");
  if(s.line==="checking") return t("Checking for changes.");
  if(s.line==="unconnected") return t("Not connected yet. Sync starts once this computer reaches our service.");
  if(s.line==="resuming") return t("Sync starts again in a moment.");
  if(s.line==="signin-refused") return t("Not syncing while signing in on this computer is refused. Sync runs once signing in works, and nothing on this computer is lost.");
  if(s.line==="again" || s.line==="spent" || s.line==="refused") return syncPassing(s, provider);
  /* A lapse with no reason known. */
  if(s.line==="lapsed") return t("Not syncing just now. Sync resumes when this computer reaches our service, and nothing on this computer is lost.");
  if(s.line==="paused") return named(t("Paused since {DATE}. It resumes when this computer reaches our service."),"{DATE}",syncDate(s.since));
  if(s.line==="conflict") return t("Changed on two computers: the newer change is in use, and the older one is kept, so nothing is lost.");
  if(s.line==="full") return t("Sync is full, so new changes stay on this computer until something is removed.");
  if(s.line==="noseat") return t("Waiting for a seat. Sync resumes when this account holds one again, and nothing on this computer is lost.");
  if(s.line==="ask") return t("Waiting for your answer about what is on this desk. Nothing syncs until then.");
  if(s.line==="removed") return syncRemovedWords(s.why);
  return t("Your catalogs, edits and settings on every computer you sign in on.");
}
let syncWaiting=null, syncWhoseShut=null;
function syncNoticeBubble(id, headText, tailText, anchor, primary, onDismiss, extra){
  const prev=document.getElementById(id); if(prev) prev.remove();
  const d=document.createElement("div");
  d.id=id; d.className="bub bub-ask e-sync-said"; d.setAttribute("role","status");
  const p=document.createElement("p"), b=document.createElement("b");
  b.textContent=headText; p.appendChild(b);
  if(tailText) p.appendChild(document.createTextNode(tailText));
  d.appendChild(p);
  const row=document.createElement("div"); row.className="tour-actions";
  if(extra && extra.label){
    const o=document.createElement("button");
    o.type="button"; o.className="btn"; o.textContent=extra.label;
    o.onclick=extra.onClick;
    row.appendChild(o);
  }
  const x=document.createElement("button");
  x.type="button"; x.className=primary ? "btn primary" : "btn"; x.textContent=t("Dismiss");
  x.onclick=()=>{ d.remove(); if(onDismiss) onDismiss(); };
  row.appendChild(x); d.appendChild(row);
  document.body.appendChild(d);
  hangBubble(d, anchor);
  return d;
}
/* "kept": a set-aside that failed with something it could not put back, which is in the folder; the desk is not the account's and
   the question still stands, so it has a notice of its own. */
function syncChoiceNotice(choice, view){
  if(choice!=="mine" && choice!=="start" && choice!=="kept") return;
  /* Sync not on after the answer (turned off here, or the folder not yet allowed): nothing says it syncs or that the account's content
     is here; Start's notice keeps what was set aside and its button. */
  const off=!!view && view.shown===true && (view.on===false || view.line==="unavailable");
  if(off && choice==="mine") return; /* plant:choice-off */
  const btn=$("#signinBtn");
  if(!btn || !btn.getClientRects().length) return;
  const tpl=choice==="mine" ? t("Syncing now, with what was already on this desk.")
    : choice==="kept" ? t("Starting from your account did not finish, and nothing was lost. What could not be put back is kept on this computer, in Etiuda's \"Set aside\" folder, and is never uploaded. The question about what is on this desk still waits for your answer.")
    : t("This desk now has your account's content. What was here before is kept on this computer, in Etiuda's \"Set aside\" folder, and is never uploaded.");
  const i=tpl.indexOf(". "), rest=off && choice==="start" && i>=0 ? tpl.slice(i+2) : tpl;
  const j=rest.indexOf(". ");
  const head=j<0 ? rest : rest.slice(0,j+1), tail=j<0 ? "" : " "+rest.slice(j+2);
  const extra=choice!=="mine" ? { label: t("Open this folder"), onClick: () => eOpenSetAside() } : null;
  const d=syncNoticeBubble("eSyncChoiceNote", head, tail, ()=>$("#signinBtn"), true, ()=>{
    const said=document.getElementById("eSyncSaid"); if(said) hangBubble(said, ()=>$("#signinBtn"));
  }, extra);
  d.dataset.choice=off ? "off" : choice;
  const said=document.getElementById("eSyncSaid"); if(said) hangBubble(said, d);
}
function syncAnswer(choice){
  const h=eHost();
  if(!h || typeof h.storeAnswer!=="function") return Promise.resolve(syncNow());
  try{ eDeskFlush(); }catch(e){} /* plant:answer-flush */
  try{
    return Promise.resolve(h.storeAnswer(String(choice||""))).then(res=>{
      if (res && res.ok) syncChoiceNotice(res.choice, res.view);
      if (res && !res.ok && res.kept === true) syncChoiceNotice("kept");
      return res && res.view ? syncRead(res.view) : syncNow();
    }, ()=>syncNow());
  }catch(e){ return Promise.resolve(syncNow()); }
}
/* WHOSE THE DESK IS: asked from the account button automatically while askNow stands, or from Account's Decide button.
   Escape and Not now answer "later" for this run only; choices close the bubble and hand "mine" or "start" to the shell. */
function askSyncWhose(origin){
  if(syncWhoseShut){ syncWhoseShut(false); syncWhoseShut=null; }
  const target=origin || (()=>$("#signinBtn"));
  const anchor=typeof target==="function" ? target() : target;
  if(!anchor || !anchor.getClientRects().length) return;
  const el=document.createElement("div");
  el.className="bub bub-ask e-sync-whose";
  el.id="eSyncWhose";
  el.setAttribute("role","alertdialog");
  el.setAttribute("aria-labelledby","eSyncWhoseT");
  const h3=document.createElement("h3"); h3.id="eSyncWhoseT";
  h3.textContent=t("Is what is on this desk yours?");
  const lead=document.createElement("p");
  lead.textContent=t("Another account was signed in here before, and its settings, edits and own cards are still on this desk. Nothing syncs until you choose.");
  const opt=(bold, rest)=>{
    const p=document.createElement("p"); p.className="e-sync-opt";
    const b=document.createElement("b"); b.textContent=t(bold);
    p.appendChild(b); p.appendChild(document.createTextNode(": "+t(rest)));
    return p;
  };
  const acts=document.createElement("div"); acts.className="tour-actions";
  const mkBtn=(label, cls, fn)=>{
    const b=document.createElement("button"); b.type="button"; b.className=cls;
    b.textContent=t(label); b.onclick=fn; acts.appendChild(b); return b;
  };
  el.appendChild(h3);
  el.appendChild(lead);
  el.appendChild(opt("It is mine", "it joins what your account syncs."));
  el.appendChild(opt("Start from my account", "this desk takes your account's content; what is here is set aside, not deleted."));
  const shut=(later)=>{
    removeEventListener("keydown", onEsc, true);
    if(syncWhoseShut===shut) syncWhoseShut=null;
    el.remove();
    if(later) syncAnswer("later");
  };
  const onEsc=e=>{ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); shut(true); } };
  addEventListener("keydown", onEsc, true);
  syncWhoseShut=shut;
  const choose=what=>{ shut(false); syncAnswer(what); };
  mkBtn("It is mine", "btn", ()=>choose("mine"));
  mkBtn("Start from my account", "btn", ()=>choose("start"));
  const laterBtn=mkBtn("Not now", "btn primary", ()=>shut(true));
  el.appendChild(acts);
  document.body.appendChild(el);
  hangBubble(el, target, {width:440});
  try{ laterBtn.focus({preventScroll:true}); }catch(_){}
}
/* SAID ONCE, FROM THE ACCOUNT CONTROL: that sync is on, at the sign-in that made the person's store, or why it is not available. The
   shell hands it until the page says it was shown (storeSaid), so a second view never says it again; while the account panel is open,
   it waits for the panel to close, since both hang from the one button. */
function syncSay(s){
  if(s.line!=="ask" && syncWhoseShut) syncWhoseShut(false);
  const wantAsk=s.line==="ask" && s.askNow && !document.getElementById("eSyncWhose");
  const wantSay=!!s.say && !document.getElementById("eSyncSaid");
  if(!wantAsk && !wantSay) return;
  const btn=$("#signinBtn");
  if(!btn || !btn.getClientRects().length) return;
  if(signinOpen){
    if(!syncWaiting) syncWaiting=()=>syncSay(syncNow());
    return;
  }
  if(wantAsk) askSyncWhose();
  if(!wantSay) return;
  /* Not available after all: a standing notice that says it syncs is taken back before the reason is said. */
  const note=s.say!=="on" ? document.getElementById("eSyncChoiceNote") : null;
  if(note && note.dataset.choice==="mine") note.remove();
  else if(note && note.dataset.choice==="start") syncChoiceNotice("start", s);
  const words=s.say==="on" ? t("Your catalogs, edits and settings now follow you to every computer you sign in on. You can turn this off in Account.")
    : s.say==="capped" || s.say==="taken-off" ? syncRemovedWords(s.say==="capped" ? "cap" : "other")
    : syncUnavailable(s.say, signinV.signedIn, true);
  const i=words.indexOf(". ");
  /* Where policy holds the switch, the line's last sentence, which says it can be turned off, is not said. */
  const tail=(i<0 || (s.say==="on" && s.held===true)) ? "" : " "+words.slice(i+2); /* plant:say-held */
  syncNoticeBubble("eSyncSaid", i<0 ? words : words.slice(0,i+1), tail, ()=>document.getElementById("eSyncChoiceNote") || $("#signinBtn"), false);
  const h=eHost();
  try{ if(h && typeof h.storeSaid==="function") h.storeSaid(); }catch(e){ /* the shell has gone */ } /* plant:sync-said-told */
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
/* On where the folder's consent was never given: the shell opens the provider's page for it at once, for the trusted click the
   preload saw on the switch's On (data-e-open="store-on"). Resolves the shell's answer, or "none". */
function syncConsent(){
  const h=eHost();
  if(!h || typeof h.storeConsent!=="function") return Promise.resolve("none");
  try{ return Promise.resolve(h.storeConsent()).catch(()=>"none"); }catch(e){ return Promise.resolve("none"); }
}
function wireSignin(){
  const h=signinHost();
  if(!h) return;
  signinNow();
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
  syncInviteAsk();
}

export {
  SIGNIN_NAMES,
  buyOffered,
  bootFirstSignin,
  closeFirstSignin,
  deskWorks,
  doorDay,
  doorHolds,
  firstSigninDue,
  firstSigninOpenNow,
  firstSigninStands,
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
  signinClicks,
  signinInvitedHtml,
  signinInvitedLine,
  signinJoinRefusedHtml,
  signinJoinRefusedNow,
  signinJoinWaitWords,
  signinCopyHtml,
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
  signinKeepsAccount,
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
  signinShown,
  signinWhen,
  syncChanged,
  syncConsent,
  syncLine,
  syncNow,
  syncOnChange,
  syncOpened,
  syncRead,
  syncSay,
  syncSet,
  askSyncWhose,
  wireSignin
};
