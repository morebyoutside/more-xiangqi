const paths = {
  music:
    'M9 18V5l12-2v13M9 18a3.5 2.8 0 1 1-7 0a3.5 2.8 0 1 1 7 0M21 16a3.5 2.8 0 1 1-7 0a3.5 2.8 0 1 1 7 0M9 9l12-2',
  mute: 'M3 3l18 18M8 18v-6M8 18a3 2.6 0 1 1-6 0a3 2.6 0 1 1 6 0M9 5l11-2v11',
  settings:
    'M9.5 4l.6-2h3.8l.6 2 2.7 1.6 2.2-.45 1.95 3.35L20 10v4l1.35 1.5-1.95 3.35-2.2-.45-2.7 1.6-.6 2h-3.8l-.6-2-2.7-1.6-2.2.45-1.95-3.35L4 14v-4L2.65 8.5 4.6 5.15l2.2.45Z M15.5 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0',
  expand: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M6 6l12 12M18 6L6 18',
  clock: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 6v6l4 2',
  undo: 'M8 4 3 9l5 5M4 9h11a5.5 5.5 0 0 1 0 11h-4',
  hint: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9Z M10 21h4M12 17v-5l-2-2m2 2 2-2',
  flip: 'M3 10V8a3 3 0 0 1 3-3h13l-3-3M21 14v2a3 3 0 0 1-3 3H5l3 3M19 5l-3 3M5 19l3-3',
  pause: 'M5 4h5v16H5zM15 4h5v16h-5z',
  play: 'M6 3l14 9-14 9z',
  book: 'M12 6C9 4 6 4 2 4v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15',
  more: 'M5 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0M21 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  new: 'M12 4v16M4 12h16',
  down: 'm6 9 6 6 6-6',
  next: 'm9 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  restart: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  flag: 'M5 22V4c5-5 10 5 15 0v11c-5 5-10-5-15 0',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l4 2',
  draw: 'M3 8h18M3 16h18',
  check: 'm4 13 5 5L20 6',
  grid: 'M3 3h18v18H3zM9 3v18m6 0V3M3 9h18m0 6H3',
}
export const icon = (id) =>
  id ? '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[id] + '"/></svg>' : ''
export const btn = (id, title, art = '', cls = '', hidden = false) =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  id +
  '" aria-label="' +
  title +
  '">' +
  icon(art) +
  (hidden ? '' : title) +
  '</button>'
