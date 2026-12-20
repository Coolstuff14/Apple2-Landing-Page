// What is on each floppy disk on the desk, by disk index (the order of meta.disks = blender/feat_disks.py PLACES
// = the cells of blender/tex/disks.jpg, drawn by tools/gen_textures_disks.py).
//   label   the name on the disk and on drive A:
//   about   one line shown when you hover the disk
//   files   what My Computer lists on A:  ({ name, content | picture | track | run + args })
//   run     id of a desktop program to start when the disk goes in (a game disk); args are passed to it
// A game only runs while its disk is in the drive: the program file on the disk is what starts it
// (site/os/apps/gamehost.js), and taking the disk out closes it. The games themselves are site/os/games/*.js.
import { gameDisk } from '../os/games/index.js';

export const FLOPPY_DISKS = [
  gameDisk('powderday'),
  gameDisk('longhaul'),
  gameDisk('icefall'),
  gameDisk('gravelcup'),
  gameDisk('crevasse'),
  { label: 'TRIP PICS', about: 'Two pictures from the trip.', files: [{ name: 'PEAK.BMP', picture: 'mountain' }, { name: 'DUSK.BMP', picture: 'sunset' }, { name: 'CAPTIONS.TXT', content: '[placeholder — add what the pictures are]' }] },
];
