import Phaser from 'phaser';

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 720,
  height: 720,
  backgroundColor: 0xf7f7f7,
  scene: {
    preload,
    create,
    update
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  }
};

const game = new Phaser.Game(config);

const TILE = 44;
const COLORS = ['red','green','yellow','blue'];

let state = {
  turnIndex: 0,
  dice: 0,
  path: [],
  pawns: []
};

function preload() {
  // load pawn svgs
  COLORS.forEach(c => {
    this.load.svg(c+'_pawn', 'assets/sprites/pawn_' + c + '.svg');
  });
  // load dice svgs 1..6
  for(let i=1;i<=6;i++) this.load.svg('dice'+i, 'assets/sprites/dice' + i + '.svg');
  // sounds
  this.load.audio('roll', 'assets/sfx/dice-roll.wav');
  this.load.audio('move', 'assets/sfx/move.wav');
  this.load.audio('win', 'assets/sfx/win.wav');
  this.load.audio('bgm', 'assets/sfx/bgm.wav');
}

function create() {
  const scene = this;
  // start bgm (loop)
  if (scene.sound.get('bgm') === null) {
    try { this.sound.add('bgm', { loop: true, volume:0.2 }).play(); } catch(e) {}
  }
  createBoardGraphics(scene);
  state.path = buildPath(scene);

  COLORS.forEach((c, ci) => {
    state.pawns[ci] = [];
    for (let p = 0; p < 4; p++) {
      const imgKey = c + '_pawn';
      const s = scene.add.image(-50,-50, imgKey);
      s.setDisplaySize(28,28);
      const homePos = homePosition(scene, ci, p);
      s.setPosition(homePos.x, homePos.y);
      s.setDataEnabled();
      s.data.set('posIndex', -1);
      s.data.set('colorIndex', ci);
      s.setInteractive({cursor:'pointer'});
      s.on('pointerup', () => onPawnClick(scene, s));
      state.pawns[ci].push(s);
    }
  });

  const rollBtn = document.getElementById('rollBtn');
  rollBtn.onclick = () => {
    if (scene.rolling) return;
    rollDice(scene);
  };

  updateTurnUI();
  state.log = (t) => {
    const el = document.getElementById('log');
    el.textContent = t;
  };
}

function update() {}

function createBoardGraphics(scene) {
  const cx = scene.scale.width/2;
  const cy = scene.scale.height/2;
  const board = scene.add.container(cx, cy);
  const bg = scene.add.rectangle(0,0, TILE*9, TILE*9, 0xffffff);
  bg.setStrokeStyle(6, 0x222222);
  board.add(bg);
  const ring = scene.add.container(-TILE*4, -TILE*4);
  for (let i=0;i<52;i++) {
    const pos = ringPosition(i);
    const rect = scene.add.rectangle(pos.x, pos.y, 36,36, 0xeeeeee).setOrigin(0.5);
    rect.setStrokeStyle(1,0xcccccc);
    if (i % 2 === 0) rect.fillColor = 0xf6f6f6;
    ring.add(rect);
  }
  board.add(ring);
}

function buildPath(scene) {
  const coords = [];
  for (let i=0;i<52;i++) {
    const p = ringPosition(i);
    coords.push({ x: scene.scale.width/2 + p.x, y: scene.scale.height/2 + p.y });
  }
  return coords;
}

function ringPosition(i) {
  const s = TILE;
  let x=0,y=0;
  if (i <= 12) { x = -6*s + i*s; y = -7*s; }
  else if (i <= 25) { x = 7*s; y = -7*s + (i-13)*s; }
  else if (i <= 38) { x = 7*s - (i-26)*s; y = 7*s; }
  else { x = -7*s; y = 7*s - (i-39)*s; }
  return {x,y};
}

function homePosition(scene, colorIndex, pawnIndex) {
  const margin = 40;
  const w = scene.scale.width;
  const h = scene.scale.height;
  const corners = [
    {x: margin + pawnIndex*22, y: margin + pawnIndex*10},
    {x: w - margin - pawnIndex*22, y: margin + pawnIndex*10},
    {x: w - margin - pawnIndex*22, y: h - margin - pawnIndex*10},
    {x: margin + pawnIndex*22, y: h - margin - pawnIndex*10}
  ];
  return corners[colorIndex];
}

function rollDice(scene) {
  scene.rolling = true;
  const result = Phaser.Math.Between(1,6);
  state.dice = result;
  const diceEl = document.getElementById('diceResult');
  diceEl.textContent = '...';
  if (scene.sound.get('roll')) scene.sound.play('roll');
  setTimeout(()=> {
    diceEl.textContent = String(result);
    state.log('Rolled: ' + result);
    scene.rolling = false;
  }, 600);
}

function onPawnClick(scene, pawn) {
  const ci = pawn.data.get('colorIndex');
  if (ci !== state.turnIndex) {
    state.log('Not your token. Wait for your turn.');
    return;
  }
  if (state.dice === 0) {
    state.log('Roll dice before moving.');
    return;
  }
  let posIndex = pawn.data.get('posIndex');
  let steps = state.dice;
  if (posIndex === -1) {
    if (steps === 6) {
      const startIndex = colorStartIndex(ci);
      movePawnToIndex(scene, pawn, startIndex);
      afterMove(scene, pawn);
    } else {
      state.log('Need a 6 to bring a token out of home.');
    }
    state.dice = 0; updateTurnUI();
    return;
  }
  const newIndex = (posIndex + steps) % state.path.length;
  movePawnToIndex(scene, pawn, newIndex);
  afterMove(scene, pawn);
  state.dice = 0; updateTurnUI();
}

function colorStartIndex(colorIndex) {
  return colorIndex * 13;
}

function movePawnToIndex(scene, pawn, index) {
  const target = state.path[index];
  pawn.data.set('posIndex', index);
  scene.tweens.add({
    targets: pawn,
    x: target.x,
    y: target.y,
    duration: 350 + (Phaser.Math.Distance.Between(pawn.x,pawn.y,target.x,target.y) * 0.2),
    ease: 'Cubic.Out',
    onComplete: () => {
      if (scene.sound.get('move')) scene.sound.play('move');
      checkCapture(scene, pawn, index);
    }
  });
}

function checkCapture(scene, movedPawn, index) {
  const movedColor = movedPawn.data.get('colorIndex');
  for (let ci=0; ci<state.pawns.length; ci++) {
    if (ci === movedColor) continue;
    for (const p of state.pawns[ci]) {
      if (p.data.get('posIndex') === index) {
        p.data.set('posIndex', -1);
        const hp = homePosition(scene, ci, Math.floor(Math.random()*4));
        scene.tweens.add({
          targets: p,
          x: hp.x, y: hp.y,
          duration: 300,
          ease: 'Back.In'
        });
        state.log('Captured token of ' + COLORS[ci]);
      }
    }
  }
}

function afterMove(scene, pawn) {
  state.turnIndex = (state.turnIndex + 1) % COLORS.length;
  updateTurnUI();
}

function updateTurnUI() {
  const el = document.getElementById('turn-color');
  el.textContent = COLORS[state.turnIndex].charAt(0).toUpperCase() + COLORS[state.turnIndex].slice(1);
}
