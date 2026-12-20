// Board games on the living room's coffee table (kits/boardgames.js): Checkers, Four in a Row, Chess, Backgammon
// against a computer opponent. Room `living` only: it needs meta.board from blender/room_living.py
// ({ center, size, box_stack { pos, size } }, Blender coordinates; the visitor's side is the couch, -y).
//   - one game is always set out on the table; the other boxes lie fanned out at the table's back left corner
//   - click the table or the board: sit down over the board (a mode). Pieces are moved by dragging or by two clicks,
//     exactly as the kit does it; the small label says what the game says ("Your move", "Thinking…", "Check", "You win")
//   - click another box (from the seat or from the room): that game is set up instead
//   - click the box of the game that is out: the opponent's strength, medium -> hard -> easy -> medium (no on-screen control)
//   - when a game is over, a click on the board sets it up again. Esc gets up; the game stays as it is.
import { createBoardGame, createGameBox, listBoardGames } from '../kits/boardgames.js';

const LEVELS = ['easy', 'medium', 'hard'];
const ITEMS = {
  board_game: { label: 'Board game', mode: 'instant', verb: 'Click to sit down to the game' },
  game_box: { label: 'Game box', mode: 'instant', verb: 'Click to set this game up' },
};

export default {
  id: 'living_board',
  needs: (meta) => !!(meta.board && meta.board.center),
  items: ITEMS,
  create(ctx) {
    const { THREE, scene, camera, canvas, meta } = ctx, B = meta.board, b2t = ctx.b2t;
    const coarse = matchMedia('(pointer: coarse)').matches, instant = ctx.still || ctx.reduceMotion;
    const SIZE = B.size[0], centre = b2t(B.center);
    const material = (p) => ctx.proxyMaterial({ color: p.color ?? 0xffffff, map: p.map || null });
    const games = listBoardGames();                       // [{ kind, title }]
    const titleOf = (k) => (games.find((g) => g.kind === k) || { title: k }).title;

    // ---- the game on the table
    let game = null, kind = '', level = 1, lastMsg = '';
    const boardBox = new THREE.Box3();
    function setGame(k) {
      if (game) game.dispose();
      game = createBoardGame(k, { THREE, size: SIZE, material, reduceMotion: ctx.reduceMotion, difficulty: level, seed: ctx.still ? 7 : undefined });
      game.group.position.copy(centre); scene.add(game.group);
      kind = k; lastMsg = '';
      boardBox.setFromCenterAndSize(centre.clone().setY(centre.y + 0.03), new THREE.Vector3(SIZE, 0.07, SIZE));
      boardItem.box.copy(boardBox);
      layout();
    }

    // ---- the boxes: fanned out so that every lid shows a strip and every title can be clicked
    const st = B.box_stack || { pos: [B.center[0] - 0.4, B.center[1] + 0.18, B.center[2]], size: 0.22 };
    const bs = st.size || 0.22, step = st.step || 0.04;
    const boxes = games.map((gm, i) => { const m = createGameBox(gm.kind, { THREE, size: bs, material }); m.userData.i = i; scene.add(m); return m; });
    const boxBounds = boxes.map(() => new THREE.Box3());
    const boxItem = ctx.items.add('game_box', ITEMS.game_box, new THREE.Box3());
    const boardItem = ctx.items.add('board_game', ITEMS.board_game, new THREE.Box3());
    function layout() {         // the game that is out lies on top (its box is the "open" one); the others below, each a step nearer the seat
      const base = b2t(st.pos), order = boxes.filter((b) => b.userData.kind !== kind).concat(boxes.filter((b) => b.userData.kind === kind));
      const n = order.length;
      order.forEach((b, j) => {
        b.position.set(base.x + ((j * 7) % 3 - 1) * 0.004, base.y + j * b.userData.height, base.z + ((n - 1) / 2 - j) * step);
        b.rotation.y = ((j * 5) % 3 - 1) * 0.035;
        b.updateMatrixWorld(true);
        boxBounds[b.userData.i].setFromObject(b);
      });
      boxItem.box.makeEmpty(); for (const bb of boxBounds) boxItem.box.union(bb);
    }
    // obstacles for the radio-controlled toys (Blender coordinates): the board with its pieces, the pile of boxes
    if (ctx.living) {
      const c = B.center, h = SIZE / 2;
      ctx.living.colliders.push({ min: [c[0] - h, c[1] - h, c[2]], max: [c[0] + h, c[1] + h, c[2] + 0.075] },
        { min: [st.pos[0] - bs / 2 - 0.01, st.pos[1] - 0.14, st.pos[2]], max: [st.pos[0] + bs / 2 + 0.01, st.pos[1] + 0.14, st.pos[2] + 0.13] });
    }
    setGame('checkers');

    // ---- picking: the board and the boxes are drawn live
    const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
    const rayAt = (x, y) => { ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1); rc.setFromCamera(ndc, camera); return rc.ray; };
    function boxUnder(ray) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < boxes.length; i++) { const p = ray.intersectBox(boxBounds[i], hitP); if (p) { const d = p.distanceTo(ray.origin); if (d < bd) { bd = d; best = i; } } }
      return best < 0 ? null : { i: best, dist: bd };
    }

    // ---- words
    const hint = () => (coarse ? 'Tap a piece, then where it goes' : 'Drag a piece, or click it and then its square · Esc gets up');
    // the label must not lie on the pieces: beside the board where the screen is wide, under the back button on a phone
    const anchor = new THREE.Vector3();
    function place() {
      if (!sitting) return;
      if (camera.aspect > 0.9) { anchor.set(centre.x + SIZE / 2 + 0.05, centre.y + 0.02, centre.z - SIZE * 0.2).project(camera); ctx.ptr.x = Math.min(window.innerWidth - 270, (anchor.x + 1) / 2 * window.innerWidth); ctx.ptr.y = (1 - anchor.y) / 2 * window.innerHeight; }
      else { ctx.ptr.x = 12; ctx.ptr.y = 52; }
    }
    const tell = (text, ms = 6000) => { place(); ctx.say(`${titleOf(kind)} — ${LEVELS[level]} opponent`, text, hint(), 'board_game', ms); };
    const message = () => { const s = game.state; return s.reason && s.turn === null ? `${s.message} (${s.reason}). Click the board to play again.` : s.message; };

    // ---- the seat over the board
    const goal = { pos: new THREE.Vector3(), target: new THREE.Vector3() }, from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, ghost = new THREE.PerspectiveCamera();
    let blend = 1, sitting = false;
    const vdir = new THREE.Vector3();
    function computeGoal() {
      // the kit's own seat for this game (a flat board is looked down on, the rack of Four in a Row is seen from the front),
      // moved back and sideways until the boxes are in the picture too. A phone held upright sees the board only.
      const wide = camera.aspect > 0.9, bx = b2t(st.pos).x, v = game.view;
      const x0 = wide ? Math.min(centre.x - SIZE / 2, bx - bs / 2) - 0.03 : centre.x - SIZE / 2 - 0.03, x1 = centre.x + SIZE / 2 + 0.03;
      const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
      vdir.set(v.pos[0] - v.target[0], v.pos[1] - v.target[1], v.pos[2] - v.target[2]);
      const d = Math.max(vdir.length(), (x1 - x0) / 2 / Math.tan(hf / 2) + 0.06);
      goal.target.set((x0 + x1) / 2, centre.y + v.target[1], centre.z + v.target[2]);
      goal.pos.copy(goal.target).addScaledVector(vdir.normalize(), d);                                    // +z = the couch side
    }
    const mode = {
      id: 'living_board', backLabel: 'Get up from the game',
      update(dt) {
        computeGoal();
        ghost.position.copy(goal.pos); ghost.lookAt(goal.target);
        if (blend < 1) {
          blend = Math.min(1, blend + dt / 0.85);
          const e = blend < 0.5 ? 4 * blend ** 3 : 1 - Math.pow(-2 * blend + 2, 3) / 2;
          camera.position.lerpVectors(from.pos, ghost.position, e); camera.quaternion.slerpQuaternions(from.quat, ghost.quaternion, e);
        } else { camera.position.copy(ghost.position); camera.quaternion.copy(ghost.quaternion); }
      },
      requestExit() { getUp(); },
    };
    function sitDown(k) {
      if (!sitting) {
        if (!ctx.modes.enter(mode)) return false;
        sitting = true; from.pos.copy(camera.position); from.quat.copy(camera.quaternion); blend = instant ? 1 : 0;
        if (instant) mode.update(0);
      }
      if (k && k !== kind) setGame(k);
      lastMsg = '';                              // said by update() once the camera has arrived
      return true;
    }
    function getUp() {
      if (!sitting) return;
      sitting = false; game.pointer(null, 'cancel');
      ctx.modes.leave({ fly: instant ? 0 : 900 });
    }
    function clickBox(i) {
      const k = games[i].kind;
      if (k !== kind) { setGame(k); lastMsg = message(); tell(lastMsg); return; }
      level = (level + 1) % LEVELS.length; game.setDifficulty(level);
      place(); ctx.say(titleOf(kind), `The opponent plays ${LEVELS[level]} from its next move.`, 'Click the box again to change it', 'board_game', 4200);
    }

    // ---- pointer, while seated
    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!sitting || blend < 1) return;
      ctx.ptr.x = e.clientX; ctx.ptr.y = e.clientY;
      const ray = rayAt(e.clientX, e.clientY);
      if (game.state.turn === null && ray.intersectBox(boardBox, hitP)) { game.reset(); lastMsg = ''; down = null; return; }      // over: set it up again
      const used = game.pointer(ray, 'down');
      down = { x: e.clientX, y: e.clientY, used, t: performance.now() };
    });
    window.addEventListener('pointermove', (e) => { if (!sitting || blend < 1) return; ctx.ptr.x = e.clientX; ctx.ptr.y = e.clientY; const used = game.pointer(rayAt(e.clientX, e.clientY), 'move'); canvas.style.cursor = used ? (e.buttons ? 'grabbing' : 'grab') : ''; });
    window.addEventListener('pointerup', (e) => {
      if (!sitting) { down = null; return; }
      const ray = rayAt(e.clientX, e.clientY), d = down; down = null;
      const used = game.pointer(ray, 'up');
      if (!d || d.used || used || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || e.target !== canvas) return;
      const b = boxUnder(ray); if (b) clickBox(b.i);
    });
    window.addEventListener('pointercancel', () => { down = null; if (sitting) game.pointer(null, 'cancel'); });

    return {
      RUN: {
        coffee_table: () => sitDown(), board_game: () => sitDown(),
        game_box: (hit) => { const k = games[hit.sub] ? games[hit.sub].kind : null; sitDown(k); },
      },
      DESCRIBE: {
        board_game: () => ({ name: `${titleOf(kind)} — ${message()}`, text: `Against the computer, ${LEVELS[level]}.`, hint: 'Click to sit down to the game' }),
        game_box: (hit) => { const k = games[hit.sub] ? games[hit.sub].kind : kind; return { name: titleOf(k), text: k === kind ? 'This one is out on the table.' : '', hint: k === kind ? 'Click to sit down to it' : 'Click to set it up' }; },
      },
      update(dt) {
        game.update(dt);
        if (sitting && blend >= 1) { const m = message(); if (m !== lastMsg) { lastMsg = m; tell(m); } }
        else if (canvas.style.cursor === 'grab' || canvas.style.cursor === 'grabbing') canvas.style.cursor = '';
      },
      pick(ray) {
        let best = null;
        const p = ray.intersectBox(boardBox, hitP);
        if (p) best = { key: 'board_game', sub: 0, dist: p.distanceTo(ray.origin), point: p.clone() };
        const b = boxUnder(ray);
        if (b && (!best || b.dist < best.dist)) best = { key: 'game_box', sub: b.i, dist: b.dist, point: ray.at(b.dist, new THREE.Vector3()) };
        return best;
      },
      busy: () => !sitting && game.busy,           // a move the visitor started, still finishing after getting up
      test: {
        get game() { return game; }, get kind() { return kind; }, get level() { return level; }, get sitting() { return sitting; }, get settled() { return blend >= 1; },
        get state() { const s = game.state; return { turn: s.turn, winner: s.winner, moves: s.moves, message: s.message, idle: game.test.idle, thinking: game.test.thinking }; },
        kinds: games.map((g) => g.kind), sitDown, getUp, setGame,
        /** CSS pixel of a named spot of the game ('c3', column '4', 'p13' ...) or of box i */
        spotPx(name) { const p = game.test.spot(name).clone(); game.group.localToWorld(p); p.project(camera); return [(p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight]; },
        boxPx(i) { const p = boxBounds[i].getCenter(new THREE.Vector3()); p.y = boxBounds[i].max.y; p.z = boxBounds[i].max.z - 0.01; p.project(camera); return [(p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight]; },
      },
    };
  },
};
