/* The section list's and the rows' glyphs, drawn in currentColor on a 24 grid with a 1.75
   stroke. A leaf, so a menu can take the same marks without joining the settings screen's imports. */
const SX_ICONS={
  "general":'<path d="M11.16 6.4L11.37 4.08L13.63 4.08L13.84 6.4L15.87 7.24L17.65 5.74L19.26 7.35L17.76 9.13L18.6 11.16L20.92 11.37L20.92 13.63L18.6 13.84L17.76 15.87L19.26 17.65L17.65 19.26L15.87 17.76L13.84 18.6L13.63 20.92L11.37 20.92L11.16 18.6L9.13 17.76L7.35 19.26L5.74 17.65L7.24 15.87L6.4 13.84L4.08 13.63L4.08 11.37L6.4 11.16L7.24 9.13L5.74 7.35L7.35 5.74L9.13 7.24z"/><circle cx="12.5" cy="12.5" r="2.75"/>',
  "appearance":'<path class="tt-a" stroke-width="2.1" d="M12.5 5.3a7.2 7.2 0 0 0 0 14.4z" fill="currentColor" stroke="none"/><circle cx="12.5" cy="12.5" r="8"/>',
  "layout":'<rect class="tt-a" stroke-width="2.1" x="3.5" y="4.5" width="7.5" height="6.5" rx="1.6" fill="currentColor" fill-opacity=".35"/><rect x="13" y="4.5" width="7.5" height="6.5" rx="1.6"/><rect x="3.5" y="13" width="7.5" height="6.5" rx="1.6"/><rect x="13" y="13" width="7.5" height="6.5" rx="1.6"/>',
  "keys":'<rect x="4.5" y="6.5" width="16" height="12" rx="2"/><path class="tt-a" stroke-width="2.1" d="M8.5 10.5h.01M12.5 10.5h.01M16.5 10.5h.01M8.5 14.5h8"/>',
  "notifications":'<rect x="4.5" y="6.5" width="16" height="12" rx="2"/><path d="M4.5 8.5l8 5.5 8-5.5"/>',
  "teams":'<path d="M4.5 12.5a8 8 0 0 1 8-8c2.6 0 5 1 6.8 2.8L20.5 9M20.5 4.5v4.5h-4.5"/><path class="tt-a" stroke-width="2.1" d="M20.5 12.5a8 8 0 0 1-8 8c-2.6 0-5-1-6.8-2.8L4.5 16M4.5 20.5v-4.5h4.5"/>',
  "data":'<path d="M4.5 12.5a8 8 0 1 0 8-8c-2.4 0-4.6 1-6.2 2.7L4.5 9M4.5 4.5v4.5h4.5"/><circle class="tt-a" stroke-width="2.1" cx="10.34" cy="14.66" r="2.6"/><path class="tt-a" stroke-width="2.1" d="M12.18 12.82L16.5 8.5M15.43 9.57l1.84 1.84M14.09 10.91l1.84 1.84"/>',
  "about":'<circle cx="12.5" cy="12.5" r="8"/><path class="tt-a" stroke-width="2.1" d="M12.5 11v5.75M12.5 8h.01"/>',
  "search":'<path class="tt-a" stroke-width="2.1" d="M15.92 15.92L20.5 20.5"/><circle cx="11" cy="11" r="6.5"/><path class="tt-a" stroke-width="2.1" d="M8.25 10a2.9 2.9 0 0 1 2.4-2.25"/>',
  "all":'<path class="tt-a" stroke-width="2.1" d="M4.75 7.5h1M4.75 12.5h1M4.75 17.5h1"/><path d="M9 7.5h10.5M9 12.5h10.5M9 17.5h7"/>',
  "user":'<circle cx="12.5" cy="8.5" r="3.5"/><path d="M5.5 20.5v-1.5a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1.5"/>',
  "app":'<path d="M4 6.5h16v11H4z"/><path d="M8 20h8"/><path class="tt-a" stroke-width="2.1" d="M7.5 10.25h9M7.5 13.75h5"/>',
  "computers":'<rect x="2.5" y="5" width="12" height="8.5" rx="1.2"/><path d="M6 17h5M8.5 13.5V17"/><rect class="tt-a" stroke-width="2.1" x="16.5" y="8" width="5" height="10" rx="1"/>',
  "people":'<circle cx="9" cy="9" r="3.2"/><circle class="tt-a" stroke-width="2.1" cx="17" cy="10" r="2.6"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><path class="tt-a" stroke-width="2.1" d="M16 14.8c2.6 0 4.4 1.5 5 4.7"/>',
  "code":'<rect x="3.5" y="6.5" width="18" height="12" rx="2.4"/><path class="tt-a" stroke-width="2.1" d="M7.5 12.5h2M11.5 12.5h2M15.5 12.5h2"/>',
  "check":'<path d="M5 13l4.5 4.5L20 7"/>',
  "close":'<path d="M6.5 6.5l12 12M18.5 6.5l-12 12"/>',
  "clock":'<circle cx="12.5" cy="12.5" r="8"/><path class="tt-a" stroke-width="2.1" d="M12.5 7.5v5l3.3 2.4"/>',
  "translate":'<path d="M4.5 19.5l4-10 4 10M6 15.5h5"/><path class="tt-a" stroke-width="2.1" d="M14.5 8.5h6M18.5 6.5l2 2-2 2M20.5 15.5h-6M16.5 13.5l-2 2 2 2"/>',
  "expand":'<path d="M14.5 4.5h6v6M20.5 4.5l-6 6M10.5 20.5h-6v-6M4.5 20.5l6-6"/>',
  "refresh":'<path class="tt-a" stroke-width="2.1" d="M12.5 4.5a8 8 0 0 1 5.7 2.3L20.5 9M20.5 4.5v4.5h-4.5"/><path d="M20.5 12.5a8 8 0 1 1-10.87-7.47"/>',
  "intents":'<path class="tt-a" stroke-width="2.1" d="M9.5 8.15V6.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1.65"/><path d="M4.5 10.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-5l-3 3v-3a2 2 0 0 1-2-2z"/>',
  "tag":'<path d="M4.5 11.2V6.5a2 2 0 0 1 2-2h4.7a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.8l-4.7 4.7a2 2 0 0 1-2.8 0L5.1 12.6a2 2 0 0 1-.6-1.4zM8.5 8.5h.01"/>',
  "note":'<path d="M4.5 6.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8l-6 6h-8a2 2 0 0 1-2-2z"/><path d="M20.5 14.5h-4a2 2 0 0 0-2 2v4"/><path class="tt-a" stroke-width="2.1" d="M8 9h9M8 12.5h5.5"/>',
  "cards":'<path class="tt-a" stroke-width="2.1" d="M8.5 9.15V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6.85a1.65 1.65 0 0 1-1.65 1.65"/><rect x="4.5" y="9.5" width="14" height="11" rx="2"/>',
  "desks":'<path class="tt-a" stroke-width="2.1" d="M8.5 8.15V6.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2h-1.65"/><rect x="4.5" y="8.5" width="12" height="8" rx="2"/><path d="M10.5 16.5v4M7.5 20.5h6"/>',
  "delete":'<path d="M4.5 7.5h16M9.5 7.5v-1.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5v1.5M6.5 7.5l.8 11.3a2 2 0 0 0 2 1.7h6.4a2 2 0 0 0 2-1.7l.8-11.3M10.5 11.5v5M14.5 11.5v5"/>',
  "forward":'<path d="M4.5 12.5h16M14.5 6.5l6 6-6 6"/>',
  "statistics":'<path d="M4.5 4.5v16h16"/><path class="tt-a" stroke-width="2.1" d="M9.5 16.5v-4M13.5 16.5v-8M17.5 16.5v-6"/>',
  "ai":'<path d="M11.5 4.5l1.6 4.9 4.9 1.6-4.9 1.6-1.6 4.9-1.6-4.9-4.9-1.6 4.9-1.6z"/><path class="tt-a" stroke-width="2.1" d="M17.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'
};
function sxIcon(name){
  const body=SX_ICONS[name];
  return body ? '<svg class="sx-ic" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
    +' stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>' : '<span class="sx-ic"></span>';
}

export { sxIcon };
