/* Settings' section glyphs, so Library and Maintenance draw the same set. Copied rather than
   imported: settings.js already imports Maintenance, and this file has to stay at the bottom. */
const LM_ICONS={
  "all":'<path class="tt-a" stroke-width="2.1" d="M4.75 7.5h1M4.75 12.5h1M4.75 17.5h1"/><path d="M9 7.5h10.5M9 12.5h10.5M9 17.5h7"/>',
  "general":'<path d="M11.16 6.4L11.37 4.08L13.63 4.08L13.84 6.4L15.87 7.24L17.65 5.74L19.26 7.35L17.76 9.13L18.6 11.16L20.92 11.37L20.92 13.63L18.6 13.84L17.76 15.87L19.26 17.65L17.65 19.26L15.87 17.76L13.84 18.6L13.63 20.92L11.37 20.92L11.16 18.6L9.13 17.76L7.35 19.26L5.74 17.65L7.24 15.87L6.4 13.84L4.08 13.63L4.08 11.37L6.4 11.16L7.24 9.13L5.74 7.35L7.35 5.74L9.13 7.24z"/><circle cx="12.5" cy="12.5" r="2.75"/>',
  "layout":'<rect class="tt-a" stroke-width="2.1" x="3.5" y="4.5" width="7.5" height="6.5" rx="1.6" fill="currentColor" fill-opacity=".35"/><rect x="13" y="4.5" width="7.5" height="6.5" rx="1.6"/><rect x="3.5" y="13" width="7.5" height="6.5" rx="1.6"/><rect x="13" y="13" width="7.5" height="6.5" rx="1.6"/>',
  "data":'<path d="M4.5 12.5a8 8 0 1 0 8-8c-2.4 0-4.6 1-6.2 2.7L4.5 9M4.5 4.5v4.5h4.5"/><circle class="tt-a" stroke-width="2.1" cx="10.34" cy="14.66" r="2.6"/><path class="tt-a" stroke-width="2.1" d="M12.18 12.82L16.5 8.5M15.43 9.57l1.84 1.84M14.09 10.91l1.84 1.84"/>',
  "search":'<path class="tt-a" stroke-width="2.1" d="M15.92 15.92L20.5 20.5"/><circle cx="11" cy="11" r="6.5"/><path class="tt-a" stroke-width="2.1" d="M8.25 10a2.9 2.9 0 0 1 2.4-2.25"/>',
  "user":'<circle cx="12.5" cy="8.5" r="3.5"/><path d="M5.5 20.5v-1.5a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1.5"/>',
  "intents":'<path class="tt-a" stroke-width="2.1" d="M9.5 8.15V6.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1.65"/><path d="M4.5 10.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-5l-3 3v-3a2 2 0 0 1-2-2z"/>',
  "categories":'<path d="M6.5 9v7.5a2 2 0 0 0 2 2h2.5M6.5 11.5h4.5"/><rect x="11.5" y="9.5" width="9" height="4" rx="1.5"/><rect x="11.5" y="16.5" width="9" height="4" rx="1.5"/><circle class="tt-a" stroke-width="2.1" cx="6.5" cy="6" r="3.375" fill="currentColor" stroke="none"/>',
  "cards":'<path class="tt-a" stroke-width="2.1" d="M8.5 9.15V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6.85a1.65 1.65 0 0 1-1.65 1.65"/><rect x="4.5" y="9.5" width="14" height="11" rx="2"/>',
  "desks":'<path class="tt-a" stroke-width="2.1" d="M8.5 8.15V6.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2h-1.65"/><rect x="4.5" y="8.5" width="12" height="8" rx="2"/><path d="M10.5 16.5v4M7.5 20.5h6"/>',
  "statistics":'<path d="M4.5 4.5v16h16"/><path class="tt-a" stroke-width="2.1" d="M9.5 16.5v-4M13.5 16.5v-8M17.5 16.5v-6"/>',
  "health":'<path class="tt-a" stroke-width="2.1" d="M7.87 12.05L9.4 7.9 12 17.1l1.62-4.15"/><path d="M3.5 12.5h4.45"/><path d="M13.55 12.5H20.5"/>',
  "teams":'<path d="M4.5 12.5a8 8 0 0 1 8-8c2.6 0 5 1 6.8 2.8L20.5 9M20.5 4.5v4.5h-4.5"/><path class="tt-a" stroke-width="2.1" d="M20.5 12.5a8 8 0 0 1-8 8c-2.6 0-5-1-6.8-2.8L4.5 16M4.5 20.5v-4.5h4.5"/>',
  "refresh":'<path class="tt-a" stroke-width="2.1" d="M12.5 4.5a8 8 0 0 1 5.7 2.3L20.5 9M20.5 4.5v4.5h-4.5"/><path d="M20.5 12.5a8 8 0 1 1-10.87-7.47"/>',
  "delete":'<path d="M4.5 7.5h16M9.5 7.5v-1.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v1.5M6.5 7.5l.8 11.3a2 2 0 0 0 2 1.7h6.4a2 2 0 0 0 2-1.7l.8-11.3M10.5 11.5v5M14.5 11.5v5"/>'
};
function lmIcon(name){
  const body=LM_ICONS[name];
  return body ? '<svg class="sx-ic" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
    +' stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>' : '<span class="sx-ic"></span>';
}
export { lmIcon };
