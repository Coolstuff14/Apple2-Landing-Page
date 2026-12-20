// The CD rack on the bookshelf (blender/feat_cdrack.py -> meta.cdrack).
// Its jewel cases are the room's `cds` item: main.js flies the disc from meta.cdrack.slots[sub].pos to the PC's CD
// drive, plays slots[sub].cover in the Media Player, and the drive sends it back to the same case. This file only
// gives the rack itself (item `cdrack`, hover only) its words.
export default {
  id: 'cdrack',
  needs: (meta) => !!meta.cdrack?.slots?.length,
  items: { cdrack: { label: 'CD rack', mode: 'hover', text: 'A plastic rack with a slot for every case, and not enough slots.' } },
  create(ctx) {
    const { slots } = ctx.meta.cdrack, covers = ctx.meta.cds?.covers || [];
    const count = `${slots.length} discs`;
    return {
      DESCRIBE: { cdrack: () => ({ name: 'CD rack', text: `${count}, a slot for most of them.`, hint: 'Click a case to play it' }) },
      test: { slots, title: (sub) => covers[slots[sub]?.cover] ?? null },
    };
  },
};
