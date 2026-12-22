/* WHAT CHANGED IN THE EDITION ON OFFER, said in the offer's bubble and shown card by card in the panel
   behind it. The comparison is edition-changes.js; a card's new text taken here waits for the load
   (card-carry.js). Words are translated as they are built, since the panel redraws half of itself. */
import { editionNoteText, wordDiff } from "./edition-changes.js";
import { takeTeamText, teamTextTaken } from "./card-carry.js";
import { newsFrom } from "./revision-news.js";
import { cardText, cardTitle } from "./card-model.js";
import { openDialog } from "./dialog.js";
import { t, counted, uiLang, editionDay } from "./ui-lang.js";
import { esc } from "./esc.js";
import { pack } from "./pack.js";
import { lang } from "./app-state.js";
import { CONTENT_LANGS } from "./content-model.js";
import { editionSaid } from "./catalog.js";
import { cardFieldKey } from "./card-fields.js";

// The bubble names this many cards and counts the rest, but never a commitment, listed first; the panel lists them all.
const EDITION_SHOWN=8;
function editionShown(items){ return Math.max(EDITION_SHOWN, items.filter(it=>it.commitment).length); }
function editionKindWord(k){
  if(k==="changed") return t("changed");
  if(k==="new") return t("new");
  if(k==="restored") return t("restored");
  if(k==="retired") return t("retired");
  return t("removed");
}
function editionCountWords(n){
  const parts=[];
  if(n.changed) parts.push(counted(n.changed,"{N} changed","{N} changed"));
  if(n.new) parts.push(counted(n.new,"{N} new","{N} new"));
  if(n.restored) parts.push(counted(n.restored,"{N} restored","{N} restored"));
  if(n.retired) parts.push(counted(n.retired,"{N} retired","{N} retired"));
  if(n.removed) parts.push(counted(n.removed,"{N} removed","{N} removed"));
  return parts;
}
function editionCountsHtml(n){
  // Each count held to its word by its own box, for the reason counted() gives for its spaces.
  return '<div class="ec-counts">'+editionCountWords(n).map(p=>'<span class="ec-n">'+esc(p)+'</span>').join(" · ")+'</div>';
}
function editionNoteHtml(note,cls){
  return '<div class="'+cls+'"><small>'+esc(t("Note for this revision"))+'</small><p>'+esc(note)+'</p></div>';
}
// The card an item is about: the edition's, except for one the edition no longer holds.
function editionCard(it,held,offered){
  const find=c=>((c&&c.cards)||[]).find(m=>String(m.id)===it.id);
  return find(it.kind==="removed"?held:offered)||find(held)||{id:it.id};
}
// What the edition does to a commitment, said on its row before anything else the row says.
function editionPledgeLine(it){
  if(!it.commitment) return "";
  return t(it.stamp==="carries"?"commits the firm":it.stamp==="on"?"now commits the firm":it.stamp==="off"?"no longer commits the firm":"commits the firm in new words");
}
function editionSubline(it,c){
  if(it.kind==="changed" && it.own) return t(teamTextTaken(c,it.id)?"the team's new text":"you have your own version");
  if(it.kind==="restored" && it.own) return t("you have your own version");
  if(it.kind==="retired" && it.asleep) return t("It comes back with your star and your edits.");
  return "";
}
// `own` answers a row's small line in place of the offer's, for a colleague's desk.
function editionRowInner(it,held,c,own,kind){
  const sub=own?own(it):editionSubline(it,c), pledge=editionPledgeLine(it), word=kind===undefined?editionKindWord(it.kind):kind;
  return (word?'<span class="ec-kind">'+esc(word)+'</span>':'')
    +'<span class="ec-t">'+esc(cardTitle(editionCard(it,held,c))||it.id)
    +(pledge?'<small>'+esc(pledge)+'</small>':'')
    +(sub?'<small>'+esc(sub)+'</small>':'')+'</span>';
}
/** The offer's half: the lead's note, the counts and the first titles, then the way to the panel.
 *  "" where an update changes no card's text and carries no note, which leaves the offer as it was. */
function editionOfferHtml(c,held,changes){
  const note=editionNoteText(c,uiLang()), items=changes.items;
  if(!items.length && !note) return "";
  const shown=editionShown(items), more=items.length-shown;
  return '<div class="ec-change">'
    +(note?editionNoteHtml(note,"ec-note"):'')
    // The rows say their own kinds; the counts stand only where some rows are not shown.
    +(more>0?editionCountsHtml(changes.counts):'')
    +(items.length?'<ul class="ec-list">'+items.slice(0,shown)
        .map(it=>'<li data-ec-id="'+esc(it.id)+'">'+editionRowInner(it,held,c)+'</li>').join("")+'</ul>':'')
    +(more>0?'<div class="ec-more">'+esc(t("and {N} more").split("{N}").join(String(more)))+'</div>':'')
    +'</div>'
    +(items.length?'<button type="button" class="ec-diff" id="ecDiff">'+esc(t("Show the differences"))+'</button>':'');
}
/* ONE FIELD, AS IT WAS AND AS IT BECOMES: each side keeps the words it shares with the other and marks
   its own. The language is the one the desk reads that field in, where that language changed. */
function editionSide(ops,mine){
  return ops.filter(o=>o.op==="same"||o.op===mine)
    .map(o=>o.op==="same"?esc(o.text):'<span class="ed-'+mine+'">'+esc(o.text)+'</span>').join("");
}
function editionFieldWord(f){ return f==="t"?t("Title"):f==="note"?t("Note"):t("Text"); }
function editionStampWord(on){ return t(on?"Commits the firm":"Does not commit the firm"); }
/* `desk` is a colleague's desk looked at: its two heads in place of Was and Becomes, and its one act, which takes
   that desk's text of a changed card into this desk's own edits, in place of the offer's pair; a new card of that
   desk's gets the place it is taken into (desk-look.js). */
function editionPaneHtml(it,held,c,desk){
  const was=((held&&held.cards)||[]).find(m=>String(m.id)===it.id)||null;
  const now=((c&&c.cards)||[]).find(m=>String(m.id)===it.id)||null;
  const mine=(pack.overrides||{})[it.id]||null, many=CONTENT_LANGS.length>1;
  const cell=(html,cls)=>'<div class="ed-cell'+(cls?" "+cls:"")+'">'+html+'</div>';
  const head=w=>'<div class="ed-head">'+esc(w)+'</div>';
  let cols=1, rows="";
  if(it.kind==="changed"){
    const blocks=["t","body","note"].map(field=>{
      const all=it.fields.filter(f=>f.field===field), pref=field==="body"?lang:uiLang();
      return all.find(f=>f.code===pref)||all[0];
    }).filter(Boolean);
    const ownOf=f=>(it.own && mine && mine[f.key]!=null && String(mine[f.key])!==cardText(now,f.field,f.code))
      ? String(mine[f.key]) : null;
    /* A commitment's reply where the agent's own stands over it is shown, in the first language it does; one the lead
       left as it was never holds the choice, since the take carries only what the lead changed (card-carry.js settleEdits). */
    if(it.commitment && !blocks.some(f=>f.field==="body" && ownOf(f)!=null)){
      const keep=[lang].concat(CONTENT_LANGS).map(l=>({field:"body", code:l, key:cardFieldKey("body",l)})).find(f=>ownOf(f)!=null);
      if(keep){ keep.kept=!it.fields.some(x=>x.key===keep.key); blocks.splice(blocks.filter(f=>f.field!=="note").length,0,keep); }
    }
    const own=blocks.map(ownOf);
    cols=own.some(v=>v!=null)?3:2;
    rows=head(desk?desk.was:t("Was"))+head(desk?desk.now:t("Becomes"))+(cols>2?head(t("Your version")):"");
    if(it.stamp){
      const ops=[{op:"del", text:editionStampWord(it.stamp!=="on")}, {op:"ins", text:editionStampWord(it.stamp==="on")}];
      rows+='<div class="ed-field">'+esc(t("Commitment"))+'</div>'+cell(editionSide(ops,"del"))+cell(editionSide(ops,"ins"))
        +(cols>2?'<div class="ed-own"></div>':"");
    }
    // The choice sits under the last of the agent's own versions, and the pressed one is the choice made.
    const last=own.map((v,i)=>v!=null && !blocks[i].kept?i:-1).reduce((a,b)=>Math.max(a,b),-1), took=teamTextTaken(c,it.id);
    // An older file's text is not the new one, so its button names the revision.
    const older=!desk && +c.rev<+(held && held.rev);
    const acts='<div class="ed-acts">'
      +'<button type="button" class="btn" data-ed-take="1" aria-pressed="'+took+'">'+esc(older ? t("Take the text of rev {R}").split("{R}").join(String(c.rev)) : t("Take the new text"))+'</button>'
      +'<button type="button" class="btn" data-ed-take="0" aria-pressed="'+!took+'">'+esc(t("Keep mine"))+'</button></div>';
    blocks.forEach((f,i)=>{
      if(blocks.length>1 || f.field!=="body" || it.stamp) rows+='<div class="ed-field">'+esc(editionFieldWord(f.field)+(many?" · "+f.code.toUpperCase():""))+'</div>';
      const ops=wordDiff(cardText(was,f.field,f.code),cardText(now,f.field,f.code));
      rows+=cell(editionSide(ops,"del"))+cell(editionSide(ops,"ins"))
        +(cols>2?'<div class="ed-own">'+(own[i]!=null?cell(esc(own[i])):"")+(i===last&&!desk?acts:"")+'</div>':"");
    });
    if(desk && desk.take) rows+='<div class="ed-acts ed-acts-desk"><button type="button" class="btn" data-ed-mine="1" aria-pressed="'
      +!!desk.taken(it)+'">'+esc(desk.take)+'</button></div>';
  } else {
    const gone=it.kind==="retired"||it.kind==="removed", m=gone?was:now, code=cardText(m,"body",lang)?lang:CONTENT_LANGS[0];
    rows=head(desk?(gone?desk.was:desk.now):t(gone?"Was":"Becomes"))+cell(esc(cardText(m,"body",code)));
    if(it.stamp) rows+='<div class="ed-field">'+esc(t("Commitment"))+'</div>'+cell(esc(editionStampWord(it.stamp!=="off")));
    const sub=desk?"":editionSubline(it,c);
    if(sub) rows+='<p class="ed-sub">'+esc(sub)+'</p>';
    if(desk && desk.place && it.kind==="new") rows+=desk.place(it);
  }
  return '<h3>'+esc(cardTitle(now||was||{})||it.id)+'</h3><div class="ed-grid ed-c'+cols+'">'+rows+'</div>';
}
/** The panel behind the offer: every card the edition changes at the left, the chosen one at the right.
 *  `o` carries the catalog offered and the one held, the changes, the edition's name (`ed`) and the catalog's to head it,
 *  and the offer's own three ways out: keep, load and back to the bubble. A colleague's desk comes as `o.desk`, its
 *  title, heads, the word for the way back and its take (editionPaneHtml); its file carries no note of its own. */
function openEditionPanel(o){
  const c=o.c, desk=o.desk||null, sub=desk?desk.sub:null, older=!desk && +c.rev<+(o.held && o.held.rev);
  /* Before a load, the list stands in this desk's order, under a heading for each: reworded here, used, the others, new, and
     those not in the file or withdrawn. */
  const used=desk ? null : new Set(newsFrom(o.held,c,o.changes,{}).items.filter(x=>x.used).map(x=>x.id));
  const group=it=>(it.kind==="retired"||it.kind==="removed") ? 4 : it.own ? 0 : used.has(it.id) ? 1 : it.kind==="changed" ? 2 : 3;
  const items=desk ? o.changes.items : o.changes.items.slice().sort((a,z)=>group(a)-group(z));
  let at=Math.max(0,items.findIndex(it=>it.own));
  const note=desk?"":editionNoteText(c,uiLang());
  const notIn=older ? t("Not in rev {R}").split("{R}").join(String(c.rev)) : t("Withdrawn");
  const heads=desk ? [] : [t("You have reworded"), t("You use"), t("Others"), t("New"), notIn];
  // The heading says the kind of its rows, so a row says it only where the heading does not.
  const rowKind=it=>desk ? undefined : group(it)===4 ? (older ? "" : t("withdrawn")) : it.kind==="restored" ? t("restored") : "";
  const rowSub=it=>(desk ? sub : it.kind==="changed" && it.own && !teamTextTaken(c,it.id) ? ()=>"" : undefined);
  const inner=it=>editionRowInner(it,o.held,c,rowSub(it),rowKind(it));
  const head=(it,i)=>{
    if(desk || (i && group(items[i-1])===group(it))) return "";
    return '<div class="ed-group"><span>'+esc(heads[group(it)])+'</span><span>'+items.filter(x=>group(x)===group(it)).length+'</span></div>';
  };
  const row=(it,i)=>head(it,i)+'<button type="button" class="ed-row" data-ed-at="'+i+'"'+(i===at?' aria-current="true"':'')+'>'
    +inner(it)+'</button>';
  openDialog({
    cls:"ed-modal",
    title:desk?desk.title:o.ed.r!=null && o.ed.e ? t("Rev {R}, {DATE}").split("{R}").join(String(o.ed.r)).split("{DATE}").join(editionDay(o.ed.e))
      : editionSaid(o.ed,t("What is new in rev {R}"),t("What is new in revision {E}")),
    name:o.name,
    back:o.back,
    body:'<div class="ed-panel" data-i18n-skip><div class="ed-left">'
      +(note?editionNoteHtml(note,"ed-note"):'')+(desk?editionCountsHtml(o.changes.counts):'')
      +'<div class="ed-list">'+items.map(row).join("")+'</div></div>'
      +'<div class="ed-pane" id="edPane" aria-live="polite"></div></div>',
    actions:desk ? '<button type="button" class="btn" id="edKeep">'+esc(desk.keep)+'</button>'
      // Over an older file the filled button is the one that keeps the newer revision.
      : older ? '<button type="button" class="btn" id="edLoad">'+esc(t("Load rev {R}").split("{R}").join(String(c.rev)))+'</button>'
        +'<button type="button" class="btn primary" id="edKeep">'+esc(t("Keep rev {R}").split("{R}").join(String(o.held.rev)))+'</button>'
      : '<button type="button" class="btn" id="edKeep">'+esc(t("Not now"))+'</button>'
        +'<button type="button" class="btn primary" id="edLoad">'+esc(c.rev!=null ? t("Load rev {R}").split("{R}").join(String(c.rev)) : t("Load the new revision"))+'</button>',
    wire:()=>{
      const pane=document.getElementById("edPane"), list=document.querySelector(".ed-list");
      const draw=()=>{
        pane.innerHTML=editionPaneHtml(items[at],o.held,c,desk);
        // A new card placed or given back: its row and the pane drawn again, and the focus put where the act left it.
        if(desk && desk.wirePlace) desk.wirePlace(pane, items[at], sel=>{
          const r=list.querySelector('[data-ed-at="'+at+'"]');
          if(r) r.innerHTML=inner(items[at]);
          draw();
          const f=sel && pane.querySelector(sel);
          if(f){ f.focus(); if(f.setSelectionRange) f.setSelectionRange(f.value.length,f.value.length); }
        });
        pane.querySelectorAll("[data-ed-mine]").forEach(b=>{
          b.onclick=()=>{
            desk.toggle(items[at]);
            const r=list.querySelector('[data-ed-at="'+at+'"]');
            if(r) r.innerHTML=inner(items[at]);
            draw();
          };
        });
        pane.querySelectorAll("[data-ed-take]").forEach(b=>{
          b.onclick=()=>{
            takeTeamText(c,items[at].id,b.getAttribute("data-ed-take")==="1");
            const r=list.querySelector('[data-ed-at="'+at+'"]');
            if(r) r.innerHTML=inner(items[at]);
            o.taken();
            draw();
          };
        });
      };
      list.querySelectorAll("[data-ed-at]").forEach(b=>{
        b.onclick=()=>{
          const was=list.querySelector('[aria-current="true"]');
          if(was) was.removeAttribute("aria-current");
          at=+b.getAttribute("data-ed-at"); b.setAttribute("aria-current","true");
          draw();
        };
      });
      document.getElementById("edKeep").onclick=o.keep;
      const ld=document.getElementById("edLoad");
      if(ld) ld.onclick=o.load;
      draw();
    }
  });
}
/* The bubble's rows follow a choice made in the panel. */
function repaintEditionRows(wrap,c,held,changes){
  changes.items.slice(0,editionShown(changes.items)).forEach(it=>{
    const li=Array.from(wrap.querySelectorAll("[data-ec-id]")).find(x=>x.getAttribute("data-ec-id")===it.id);
    if(li) li.innerHTML=editionRowInner(it,held,c);
  });
}

export {
  editionCountWords,
  editionOfferHtml,
  editionPaneHtml,
  openEditionPanel,
  repaintEditionRows
};
