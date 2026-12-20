// "game" was Powder Day's own program. The game now lives on its floppy (games/powderday.js) and runs in the
// game host like the others; this id stays so that open('game') from older links still does the right thing.
export default {
  id: 'game', title: 'Powder Day', icon: 'game',
  open: (sys, args) => sys.open('gamehost', { ...args, game: 'powderday' }),
};
