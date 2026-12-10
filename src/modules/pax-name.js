/* THE CUSTOMER'S NAME AS THE ENGINE WRITES IT, in one place because two readers must agree on it: a reply's {NAME_VOCATIVE} fill
   and the tab that names the conversation. A leaf that imports nothing, so either may import it without joining a cycle.
   (The vocative a Polish reply declines the first name into is the fill's, since it depends on the card's language;
   the tab names the person, so it carries the name as the chat gave it, written once, in capitals as a name is.) */

// Proper-case a passenger name so ALL CAPS / all-lowercase inputs still read as "John".
// Hyphenated parts are handled separately (MARY-JANE → Mary-Jane).
function formatPaxName(raw){
  return String(raw||"").trim().replace(/\s+/g," ").split(" ").filter(Boolean).map(w=>
    w.split("-").map(p=>{
      if(!p) return p;
      return p.charAt(0).toUpperCase()+p.slice(1).toLowerCase();
    }).join("-")
  ).join(" ");
}
/* The first name alone, shaped as formatPaxName shapes it; "" for no name. */
function paxFirstName(raw){ return formatPaxName(raw).split(" ")[0]||""; }
export { formatPaxName, paxFirstName };
