// File > Print. The desktop has no printer of its own: it hands the job to the host through sys.room.send('print', job),
// where a printer may be listening (in the bedroom: site/src/features/printer.js, on 'os:print').
//
//   job = { title, kind: 'text',  text }                                   plain text, any length
//       | { title, kind: 'image', image: HTMLCanvasElement | data URL }    a picture (a copy: the sender may go on drawing)
//
// The job object is delivered by reference and synchronously. A printer that takes it sets `job.accepted = true`
// (and `job.queued` = how many jobs are ahead of it, optionally `job.where` = a line saying where the printer stands)
// before send() returns. A job nobody accepted means there is no printer: the standalone page, a room without one.

import { h } from './dom.js';
import { button, dialog } from './ui.js';
import { icon } from './icons.js';

/** A copy of a canvas as it is now, for an image job. */
export function snapshot(canvas) {
  const c = canvas.ownerDocument.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  c.getContext('2d').drawImage(canvas, 0, 0);
  return c;
}

/** Send a job to the printer. Returns true when a printer took it; otherwise says so in a message box. */
export function printJob(sys, { title, kind, text, image }, winIcon = 'about') {
  const job = { title: String(title || 'Untitled').slice(0, 60), kind: kind === 'image' ? 'image' : 'text', accepted: false, queued: 0 };
  if (job.kind === 'image') job.image = image; else job.text = String(text ?? '');
  sys.room.send('print', job);
  if (!job.accepted) {
    sys.msgBox({ title: 'Print', icon: 'warn', winIcon, text: 'No printer is connected.\n\nCheck the cable on LPT1 and that the printer is switched on, then try again.' });
    return false;
  }
  // a note that goes away by itself: the printer is across the room, behind the monitor
  const ahead = (job.queued > 0 ? `\n${job.queued} document${job.queued === 1 ? '' : 's'} ahead of it.` : '') + (typeof job.where === 'string' && job.where ? `\n${job.where.slice(0, 80)}` : '');
  dialog(sys, { title: 'Printing', icon: winIcon, w: 250, modal: false, silent: true }, (win, done) => {
    win.body.append(
      h('div.os-dialog-row', null, icon('info', 32), h('div.os-dialog-text', { text: `Now printing\n${job.title}\non the dot matrix printer (LPT1).${ahead}` })),
      h('div.os-dialog-btns', null, button('OK', () => done(true), { default: true })),
    );
    const timer = setTimeout(() => done(true), 2600);
    win.on('close', () => clearTimeout(timer));
  });
  return true;
}
