const icons={
 map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
 next:'<path d="m9 5 7 7-7 7"/>',prev:'<path d="m15 5-7 7 7 7"/>',
 rotate:'<path d="M8 5c-4 .9-6 3.4-6 6 0 4 4 7 10 7s10-3 10-7c0-3-3-5-7-6m-3-3 3 3-3 3"/>',
 key:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.2m3.7 0h.2m3.7 0h.2m3.7 0h.2M6 12h.2m3.7 0h.2m3.7 0h.2m3.7 0h.2M8 15h8"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
 full:'<path d="M3 9V4h6m6 0h6v5m0 6v5h-6M9 20H3v-5"/>',
 settings:'<circle cx="12" cy="12" r="3.4"/><path d="m9.5 3 .7-1h3.6l.7 2 2 .9 2.1-.7 2.4 3.2-.9 2 .6 1.8 1.3 1v2.4l-2.1 1-.9 1.6.1 2-3.2 2-1.8-1.1-2 .2-1.5 1.5-3.4-1-.2-2.4-1.5-1.3-2.2-.1L2 13.6l1.5-1.5.1-2L2.5 8.5l1.9-3.1 2.3.3L8.5 5Z"/>',
 sound:'<path d="M3 9h4l5-5v16l-5-5H3zm13-1a5.8 5.8 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3zm13 1 5 5m0-5-5 5"/>',
 road:'<path d="M4 21 8 3m8 0 4 18M12 4v2m0 4v3m0 4v4"/>',
 turn:'<path d="M21 18h-9a3 3 0 1 1 0-6h2a3 3 0 1 0 0-6H3m3-3L3 6l3 3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 timer:'<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 8 3-4"/>',
 wheel:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2"/><path d="M3 11c6-2 12-2 18 0M3 12q7 0 8 9m10-9q-7 0-8 9"/>',
 go:'<path d="m5 5 6 7-6 7m9-14 6 7-6 7"/>',
 car:'<path d="m3 11 3-6h12l3 6m-18 0h18v7H3ZM6 14h2m8 0h2M5 18v2m14-2v2M2 9h2m16 0h2"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
 photo:'<path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
 left:'<path d="M19 12H4l6-6m-6 6 6 6"/>',
 right:'<path d="M5 12h15l-6-6m6 6-6 6"/>',
 close:'<path d="M5 5l14 14m0-14L5 19"/>'
}
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>'

