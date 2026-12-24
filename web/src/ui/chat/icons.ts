// Small line icons, drawn for Wohn (1.6 px strokes on a 20 px grid, round ends), as SVG strings.
const svg = (d: string, extra = "") =>
  `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
export const ICON = {
  expand: svg('<path d="M12 3.5h4.5V8M8 16.5H3.5V12M16.5 3.5l-5 5M3.5 16.5l5-5"/>'),
  collapse: svg('<path d="M16 8.5h-4.5V4M4 11.5h4.5V16M11.5 8.5l5-5M8.5 11.5l-5 5"/>'),
  close: svg('<path d="M5 5l10 10M15 5L5 15"/>'),
  // (the sessions down the side, on a phone: a panel with its edge at the left, FUN-334)
  side: svg('<rect x="3" y="4" width="14" height="12" rx="2.5"/><path d="M8 4v12"/>'),
  // (the tray, a shallow box with a block going in; the desk, a block standing on a line: FUN-229)
  tray: svg('<path d="M3 12.5h14v2.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><rect x="7" y="5" width="6" height="5" rx="1.4"/><path d="M10 2.5v1"/>'),
  desk: svg('<path d="M3 15.5h14"/><rect x="6.5" y="8" width="7" height="6" rx="1.6"/><path d="M10 4v2.5M8.5 5.5L10 4l1.5 1.5"/>'),
  send: svg('<path d="M10 16V4.5M5 9.5l5-5 5 5"/>'),
  picture: svg('<rect x="3" y="4" width="14" height="12" rx="2.5"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="M3.5 14l4-3.5 3 2.5 2.5-2 3.5 3"/>'),
  terminal: svg('<rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M6 8.5l2.5 2-2.5 2M10.5 12.5h3.5"/>'),
  stop: svg('<rect x="5" y="5" width="10" height="10" rx="2"/>'),
  play: svg('<path d="M7 5.5v9l7.5-4.5z"/>'),
  pause: svg('<path d="M7.5 5v10M12.5 5v10"/>'),
  shell: svg('<path d="M5 7l3 3-3 3M10 13.5h5"/>'),
  chat: svg('<path d="M4.5 4h11a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H9l-3.5 2.5v-2.5h-1a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>'),
  down: svg('<path d="M10 4.5V15M5 10.5l5 5 5-5"/>'),
  open: svg('<path d="M8 5.5H5.5a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5H13a1.5 1.5 0 0 0 1.5-1.5V12M11 3.5h5.5V9M16.5 3.5L9 11"/>'),
  copy: svg('<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5h-6A1.5 1.5 0 0 0 4 5v6.5A1.5 1.5 0 0 0 5.5 13H7"/>'),
  search: svg('<circle cx="9" cy="9" r="5"/><path d="M13 13l3.5 3.5"/>'),
};
// Claude's mark in Wohn: a soft eight-armed spark (not Anthropic's logo), as on the blocks' screens.
export const SPARK = `<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${
  [0, 45, 90, 135].map((a) => `<path d="M10 3.2v13.6" transform="rotate(${a} 10 10)"/>`).join("")}</g></svg>`;
