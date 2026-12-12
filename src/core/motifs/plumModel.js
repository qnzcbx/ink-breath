// 画稿坐标，单位为 1825 × 862 画幅上的一格。参数 u = 节点序号 + 段内进度。
const PI = Math.PI,
  TAU = PI * 2;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const add = ([x, y], [a, b]) => [x + a, y + b];
const sub = ([x, y], [a, b]) => [x - a, y - b];
const mul = ([x, y], s) => [x * s, y * s];
const lengthOf = ([x, y]) => Math.hypot(x, y);
const unit = (p) => mul(p, 1 / (lengthOf(p) || 1));
const normal = ([x, y]) => [-y, x];
const polar = (a, r = 1) => [Math.cos(a) * r, Math.sin(a) * r];
const deg = (a) => (a * PI) / 180;
const cubic = (a, b, c, d, t) =>
  mix(mix(mix(a, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, d, t), t), t);
// 沿用墨竹 V3 的确定性墨粒和噪声场。每个部件各自取种，编辑一瓣不会改变邻枝。
function hash(x, y, z) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1446648777)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j);
  return lerp(
    lerp(hash(i, j, z), hash(i + 1, j, z), u),
    lerp(hash(i, j + 1, z), hash(i + 1, j + 1, z), u),
    v,
  );
}
function seedOf(id) {
  let n = 5381;
  for (const ch of id) n = Math.imul(n, 33) ^ ch.charCodeAt(0);
  return n;
}

function randomFor(id) {
  let n = seedOf(id);
  return () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}
// 由山石的 Catmull-Rom 曲线改写，折点收紧切线，宽度单独插值。
function at(nodes, u) {
  const i = Math.min(nodes.length - 2, Math.floor(u)),
    t = u - i;
  const a = nodes[Math.max(0, i - 1)].p,
    b = nodes[i].p,
    c = nodes[i + 1].p,
    d = nodes[Math.min(nodes.length - 1, i + 2)].p;
  const span = lengthOf(sub(c, b));
  const tangent = (v, k) => mul(unit(v), Math.min(lengthOf(v) / 6, span * 0.36) * k);
  return cubic(
    b,
    add(b, tangent(sub(c, a), nodes[i].flow)),
    sub(c, tangent(sub(d, b), nodes[i + 1].flow)),
    c,
    t,
  );
}
class PlumComposition {
  trunks = [];
  branches = [];
  blossoms = [];
  buds = [];
  knots = [];
}
class PlumTrunk {
  constructor(id, points, ink, depth) {
    this.id = id;
    this.ink = ink;
    this.depth = depth;
    this.wood = 'old';
    this.nodes = points.map(([x, y, width, flow = 1]) => ({ p: [x, y], width, flow }));
  }
}
class PlumBranch extends PlumTrunk {
  constructor(id, parent, u, width, points, ink, wood, depth, origin) {
    super(
      id,
      [[0, 0, width], ...points.map(([x, y, ...rest]) => [x - origin[0], y - origin[1], ...rest])],
      ink,
      depth,
    );
    Object.assign(this, { parent, u, wood });
  }
}
class PlumPetal {
  constructor(id, index, r) {
    this.id = id;
    this.angle = index * 72 + (r() - 0.5) * 13;
    this.length = 0.89 + r() * 0.18;
    this.width = 0.407 + r() * 0.084;
    this.lean = (r() - 0.5) * 0.26;
    this.round = 0.87 + r() * 0.31;
    this.dent = 0.012 + r() * 0.039;
    this.ink = 0.67 + r() * 0.32;
  }
}
class PlumStamen {
  constructor(i, count, r) {
    this.angle = (TAU * (i + r() * 0.8)) / count;
    this.length = 0.19 + r() * 0.265;
    this.bend = (r() - 0.5) * 0.14;
    this.anther = 0.68 + r() * 0.79;
    this.ink = 0.54 + 0.44 * r();
  }
}
class PlumBlossom {
  constructor(id, parent, u, offset, radius, face, rotation, tilt, open) {
    Object.assign(this, { id, parent, u, offset, radius, face, rotation, tilt, open });
    const r = randomFor(id);
    this.petals = Array.from({ length: 5 }, (_, i) => new PlumPetal(id + '-' + i, i, r));
    const n = face === 'back' ? 0 : Math.round(26 * open);
    this.stamens = Array.from({ length: n }, (_, i) => new PlumStamen(i, n, r));
  }
}
class PlumBud {
  constructor(id, parent, u, offset, radius, angle, stage, ink) {
    Object.assign(this, { id, parent, u, offset, radius, angle, stage, ink });
    this.open = { closed: 0.12, swelling: 0.42, half: 0.72 }[stage];
  }
}
function composition() {
  const scene = new PlumComposition();
  const draft = new Map();
  function trunk(id, ink, depth, points) {
    const b = new PlumTrunk(id, points, ink, depth);
    scene.trunks.push(b);
    draft.set(id, b.nodes);
  }
  function branch(id, parent, u, width, points, ink = 0.95, wood = 'shoot', depth = 1) {
    const p = at(draft.get(parent), u);
    const b = new PlumBranch(id, parent, u, width, points, ink, wood, depth, p);
    scene.branches.push(b);
    draft.set(
      id,
      b.nodes.map((n) => ({ ...n, p: add(n.p, p) })),
    );
  }
  function anchor(parent, u, x, y) {
    return sub([x, y], at(draft.get(parent), u));
  }
  function flower(id, parent, u, x, y, ...args) {
    scene.blossoms.push(new PlumBlossom(id, parent, u, anchor(parent, u, x, y), ...args));
  }
  function bud(id, parent, u, x, y, ...args) {
    scene.buds.push(new PlumBud(id, parent, u, anchor(parent, u, x, y), ...args));
  }
  function knot(parent, u, side, size, reach, angle) {
    scene.knots.push({ id: 'scar-' + parent + '-' + u, parent, u, side, size, reach, angle });
  }
  // 远景两枝。原稿的上缘留给纤细的梢尖，下缘横枝在浓干之后。
  trunk('veil', 0.29, 0, [
    [-30, 510, 24],
    [5, 441, 15],
    [29, 408, 12, 0.42],
    [54, 383, 9],
    [64, 356, 7, 0.5],
    [87, 325, 5],
    [108, 285, 4],
    [127, 242, 3, 0.3],
    [145, 214, 2],
    [162, 160, 0.22],
  ]);
  branch(
    'veil-fork',
    'veil',
    2,
    4,
    [
      [22, 368, 2.9],
      [17, 317, 0.42],
    ],
    0.27,
    'shoot',
    0,
  );
  branch(
    'veil-east',
    'veil',
    5,
    3.5,
    [
      [111, 320, 3],
      [144, 301, 0.3],
    ],
    0.31,
    'shoot',
    0,
  );
  branch(
    'veil-tip',
    'veil',
    8,
    1.9,
    [
      [163, 208, 1.2],
      [185, 190, 0.25],
    ],
    0.28,
    'shoot',
    0,
  );
  branch('veil-gap', 'veil', 6.75, 2, [[112, 242, 0.45]], 0.25, 'shoot', 0);
  trunk('echo', 0.29, 0, [
    [129, 634, 16],
    [197, 621, 11],
    [245, 606, 8, 0.5],
    [266, 598, 7],
    [300, 606, 5, 0.26],
    [343, 585, 4],
    [369, 578, 2.8],
    [405, 555, 0.2],
  ]);
  branch(
    'echo-tail',
    'echo',
    6,
    3.1,
    [
      [404, 584, 2],
      [453, 591, 0.35],
    ],
    0.28,
    'shoot',
    0,
  );
  // 老干与折出的横枝。最后一列控制转折处的顿挫，宽度为全截面。
  trunk('root', 0.98, 1, [
    [-61, 719, 135],
    [-27, 664, 110],
    [3, 616, 84],
    [11, 558, 63, 0.52],
    [-8, 508, 36],
    [-43, 461, 14],
  ]);
  branch(
    'bow',
    'root',
    1.56,
    91,
    [
      [42, 638, 76],
      [82, 645, 59, 0.4],
      [133, 628, 59],
      [161, 620, 69, 0.52],
      [189, 620, 66, 0.32],
      [218, 642, 52],
      [230, 681, 45],
      [243, 713, 49, 0.36],
      [274, 723, 36],
      [314, 747, 42, 0.48],
      [351, 777, 30],
      [385, 786, 26, 0.28],
      [421, 768, 18],
      [440, 745, 14],
      [470, 716, 11],
      [503, 704, 6],
    ],
    0.98,
    'old',
  );
  branch(
    'rise',
    'root',
    2.47,
    63,
    [
      [31, 550, 47, 0.53],
      [77, 518, 29],
      [108, 488, 25, 0.6],
      [153, 467, 22, 0.32],
      [170, 438, 14],
      [181, 402, 13, 0.34],
      [215, 383, 10],
      [254, 366, 8, 0.4],
      [291, 337, 6],
      [305, 313, 3.8],
      [322, 276, 2.7],
      [344, 234, 2.5],
      [368, 198, 2.1, 0.56],
      [393, 157, 1.7],
      [404, 132, 1.4],
      [433, 95, 0.28],
    ],
    0.99,
    'aged',
  );
  // 起笔处保留断枝和反折，侧枝不按等距递归。
  branch('east', 'rise', 9, 5.3, [
    [322, 325, 4],
    [347, 319, 4.5, 0.44],
    [373, 303, 3.4],
    [416, 299, 2.7, 0.56],
    [455, 292, 2.2],
    [502, 274, 0.32],
  ]);
  branch('upright', 'rise', 6, 4.9, [
    [187, 378, 3],
    [190, 354, 3.3, 0.4],
    [198, 328, 0.38],
  ]);
  branch('hang', 'rise', 7.18, 3.6, [
    [232, 386, 2.5],
    [237, 404, 0.43],
  ]);
  branch('north', 'rise', 11.15, 2.9, [
    [307, 246, 2.1],
    [294, 217, 0.5],
  ]);
  branch('spur', 'rise', 3, 4.3, [
    [100, 478, 3.2],
    [108, 460, 0.3],
  ]);
  branch('reed', 'rise', 12.53, 2.6, [[354, 195, 0.22]]);
  branch('star', 'rise', 13.38, 2.1, [
    [396, 179, 1.6],
    [420, 170, 0.3],
  ]);
  branch('tip', 'rise', 15, 1.6, [[392, 128, 0.35]]);
  branch('east-eye', 'east', 3, 2.9, [[394, 278, 0.45]]);
  branch('east-low', 'east', 4, 2.2, [
    [434, 302, 1.35],
    [448, 309, 0.38],
  ]);
  branch('fork', 'bow', 14.92, 4.1, [
    [478, 695, 2.6],
    [489, 679, 0.27],
  ]);
  branch('sweep', 'bow', 15, 10, [
    [509, 704, 7],
    [556, 693, 6, 0.4],
    [616, 690, 5.1],
    [651, 702, 3.8],
    [685, 717, 4.2, 0.3],
    [733, 729, 3.3],
    [772, 726, 3.1, 0.4],
    [821, 713, 2.8],
    [845, 706, 2.7],
    [902, 697, 1.8],
    [951, 673, 0.28],
  ]);
  branch('lantern', 'sweep', 3.06, 4.4, [
    [646, 678, 3.3],
    [680, 663, 3.7, 0.5],
    [719, 639, 2.6],
    [752, 618, 2],
    [788, 577, 0.24],
  ]);
  branch('starling', 'lantern', 4, 1.92, [[770, 614, 0.17]]);
  branch('sleeve', 'sweep', 4.49, 3.9, [
    [687, 700, 2.3],
    [711, 680, 1.94],
    [731, 681, 0.24],
  ]);
  branch('pendant', 'sweep', 6.45, 2.8, [
    [772, 738, 2],
    [785, 756, 0.32],
  ]);
  branch('one', 'sweep', 8.53, 2.4, [[851, 685, 0.24]]);
  branch('two', 'sweep', 9.73, 1.85, [[916, 704, 0.26]]);
  branch('shade', 'sweep', 1.48, 2.7, [[552, 715, 0.32]]);
  branch(
    'broken',
    'bow',
    5.55,
    7,
    [
      [226, 613, 5.5],
      [246, 619, 2],
    ],
    0.94,
    'aged',
  );
  branch(
    'shard',
    'bow',
    6.34,
    5,
    [
      [195, 665, 3.8],
      [199, 688, 1.9, 0.4],
      [201, 714, 0.27],
    ],
    0.88,
    'aged',
  );
  branch(
    'splinter',
    'bow',
    9.47,
    3.4,
    [
      [295, 755, 2.1],
      [306, 778, 1],
      [318, 798, 0.23],
    ],
    0.66,
    'aged',
  );
  branch(
    'snag',
    'root',
    3,
    12,
    [
      [37, 529, 7, 0.35],
      [48, 492, 0.27],
    ],
    0.94,
    'aged',
  );
  branch('ice', 'bow', 13, 4.1, [
    [443, 766, 3],
    [466, 760, 0.26],
  ]);
  // 瘿节与枯折。侧别沿截面法线，断茬角度为画面角度。
  knot('root', 2.04, 1, 16, 32, -19);
  knot('rise', 1.03, -1, 9, 17, -67);
  knot('rise', 4, 0.86, 6, 16, -42);
  knot('rise', 5.88, -0.8, 6, 11, -98);
  knot('bow', 1.27, -0.92, 11, 25, -127);
  knot('bow', 3.86, -0.89, 8, 17, -48);
  knot('bow', 5.72, -0.94, 10, 21, 13);
  knot('bow', 8.18, 0.91, 9, 12, 164);
  knot('bow', 10.15, -0.92, 8, 21, 9);
  knot('bow', 12.31, 0.84, 6, 10, 108);
  knot('bow', 13.53, -0.74, 5, 13, -78);
  // 花心位置通过花梗相对枝上锚点记录。花面旋转角与俯仰角相互独立。
  flower('frost', 'rise', 10.65, 323, 273, 42, 'front', -87, 13, 0.99);
  flower('snow', 'lantern', 1.18, 657, 657, 46, 'oblique', -84, 27, 0.98);
  flower('wing', 'upright', 2.21, 196, 342, 25, 'side', -84, 66, 0.77);
  flower('turn', 'sleeve', 2.04, 714, 681, 21, 'back', 6, 49, 0.8);
  flower('far-north', 'veil', 5.44, 95, 290, 32, 'oblique', -101, 29, 0.96);
  flower('far-west', 'veil-fork', 0.98, 19, 358, 29, 'side', -66, 52, 0.85);
  flower('far-east', 'echo', 3.49, 278, 568, 35, 'front', -77, 22, 0.96);
  bud('first', 'spur', 0.78, 105, 465, 13, -77, 'half', 0.97);
  bud('dew', 'upright', 1.48, 177, 365, 7, -144, 'swelling', 0.91);
  bud('bell', 'hang', 1.21, 236, 406, 13, 81, 'swelling', 0.89);
  bud('pair', 'hang', 0.9, 250, 390, 10, 23, 'half', 0.86);
  bud('heart', 'north', 1.39, 296, 220, 14, -111, 'swelling', 0.98);
  bud('sky', 'tip', 0.45, 394, 128, 7, -126, 'closed', 0.92);
  bud('high', 'star', 0.38, 401, 178, 9, -16, 'swelling', 0.84);
  bud('open', 'east-eye', 0.39, 391, 281, 12, -52, 'swelling', 0.92);
  bud('rain', 'east-low', 1, 445, 308, 8, 24, 'closed', 0.88);
  bud('drop', 'shade', 0.39, 548, 713, 9, 35, 'closed', 0.94);
  bud('bird', 'starling', 0.15, 765, 616, 6, -14, 'closed', 0.88);
  bud('north-tip', 'lantern', 4.66, 776, 584, 4, -72, 'closed', 0.8);
  bud('west', 'sweep', 6.83, 777, 725, 13, -33, 'half', 0.84);
  bud('late', 'pendant', 1.25, 783, 752, 10, 65, 'swelling', 0.87);
  bud('seed', 'one', 0.38, 851, 689, 11, -49, 'swelling', 0.94);
  bud('tail', 'two', 0.5, 912, 703, 6, 33, 'closed', 0.84);
  bud('hush', 'echo', 4.98, 349, 571, 9, -69, 'swelling', 0.31);
  bud('mist', 'echo', 6.71, 393, 559, 6, -34, 'closed', 0.22);
  bud('low', 'echo-tail', 1, 416, 595, 7, 41, 'closed', 0.24);
  bud('pearl', 'veil-gap', 0.65, 111, 241, 10, -119, 'swelling', 0.3);
  bud('dim', 'veil-east', 1.3, 136, 305, 10, -20, 'swelling', 0.25);
  bud('rim', 'veil-tip', 0.31, 157, 211, 7, -26, 'closed', 0.29);
  bud('fleck', 'veil', 8.69, 150, 176, 6, -96, 'closed', 0.24);
  bud('shade-top', 'veil-fork', 1.41, 17, 320, 10, -78, 'swelling', 0.31);

  return scene;
}
// 左右笔压分别扰动，老枝的树瘤不沿中轴对称。
function section(b, u) {
  const nodes = b.nodes,
    last = nodes.length - 1,
    i = Math.min(last - 1, Math.floor(u)),
    t = u - i;
  const p = at(nodes, u);
  const tang = unit(sub(at(nodes, Math.min(last, u + 0.005)), at(nodes, Math.max(0, u - 0.005))));
  const n = normal(tang),
    z = b.seed;
  const w = lerp(nodes[i].width, nodes[i + 1].width, t);
  const old = b.wood !== 'shoot';
  const pressure = old
    ? 1 + 0.1 * Math.cos(u * 5 + z)
    : 0.96 + 0.09 * Math.sin(u * 8 + z) + 0.15 * Math.exp(-t * 16);
  const rough = old ? 0.089 : 0.1;
  const width = (side) =>
    w *
    0.5 *
    pressure *
    (1 +
      rough *
        ((noise(u * 4, side, z) - 0.5) * 2.5 +
          (noise(u * 17, side, z) - 0.5) * 1.4 +
          (noise(u * 49, side, z) - 0.5)));
  return { p, n, tang, a: width(-1), b: width(1), u };
}
function edge(s, v) {
  return add(s.p, mul(s.n, v * (v < 0 ? s.a : s.b)));
}
export function resolvePlum() {
  const model = composition();
  const tree = new Map(),
    stems = [];
  for (const def of [...model.trunks, ...model.branches]) {
    const parent = tree.get(def.parent);
    const origin = parent ? at(parent.nodes, def.u) : [0, 0];
    const b = {
      ...def,
      nodes: def.nodes.map((n) => ({ ...n, p: add(n.p, origin) })),
      seed: seedOf(def.id),
      sections: [],
    };
    for (let i = 1; i < b.nodes.length; i++) {
      const count = Math.ceil(lengthOf(sub(b.nodes[i].p, b.nodes[i - 1].p)) * 1.55) + 2;
      for (let k = 0; k < count; k++) b.sections.push(section(b, i - 1 + k / count));
    }
    b.sections.push(section(b, b.nodes.length - 1));
    b.outline = b.sections.map((s) => edge(s, -1)).concat(b.sections.map((s) => edge(s, 1)).reverse());
    tree.set(b.id, b);
    stems.push(b);
  }
  const knots = model.knots.map((k) => {
    const s = section(tree.get(k.parent), k.u),
      p = edge(s, k.side);
    return { ...k, p, end: add(p, polar(deg(k.angle), k.reach)) };
  });
  const flowers = [...model.blossoms, ...model.buds].map((f) => {
    const b = tree.get(f.parent),
      base = at(b.nodes, f.u),
      center = add(base, f.offset);
    const dir = polar(deg(f.angle ?? f.rotation)),
      r = f.radius;
    const calyx = add(center, mul(dir, -r * (f.stage ? 0.7 : f.face === 'side' ? 0.14 : 0.31)));
    const bend = add(mix(base, calyx, 0.54), mul(normal(dir), r * 0.08));
    const stalk = Array.from({ length: 16 }, (_, i) => cubic(base, bend, bend, calyx, i / 15));
    const flower = { ...f, base, center, calyx, stalk, dir, depth: b.depth };
    flower.lobes = f.stage
      ? budLobes(flower)
      : f.petals.map((p) => petal(flower, p)).sort((a, b) => a.order - b.order);
    return flower;
  });
  return { stems, knots, flowers };
}
// 一瓣分左右两道弧。俯仰将远瓣压短，瓣根收拢、瓣尖抬起，近瓣最后盖住花心。
function petal(f, p) {
  const theta = deg(p.angle),
    z = Math.sin(deg(f.tilt)),
    face = Math.cos(theta);
  const open = f.open,
    r = f.radius;
  const map = (x, y) => {
    const side = x * Math.sin(theta) + y * Math.cos(theta),
      fore = x * face - y * Math.sin(theta);
    const projection = fore * Math.cos(deg(f.tilt)) + z * x * (1.48 - open) + z * 0.12 * x * x;
    return add(
      f.center,
      add(mul(f.dir, r * projection), mul(normal(f.dir), r * side * (0.66 + 0.34 * open))),
    );
  };
  const tip = p.length,
    w = p.width,
    lean = p.lean;
  const base = [-0.07, 0],
    end = [tip, lean];
  const path = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const [x, y] =
      i <= 40
        ? cubic(base, [0.19, -w * 1.49], [tip + p.round * 0.027, -w * 1.39 + lean * 0.68], end, t * 2)
        : cubic(end, [tip + 0.045, w * 1.41 + lean], [0.17, w * 1.42], base, t * 2 - 1);
    const notch = p.dent * Math.exp(-(((t - 0.48) * 24) ** 2));
    path.push(map(x - notch, y));
  }
  return { id: p.id, path, order: -face, ink: p.ink, tip: map(tip, lean) };
}
function budLobes(f) {
  const r = f.radius,
    side = normal(f.dir);
  const rand = randomFor(f.id + '-cup');
  const bias = (rand() - 0.5) * 0.36;
  const ratio = 0.84 + rand() * 0.25;
  const map = ([x, y]) => add(f.center, add(mul(f.dir, r * x), mul(side, r * y)));
  const lobes = [];
  const count = f.stage === 'half' ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const sign = [0.55, -0.84][i],
      spread = f.open * sign;
    const top = [1 - i * 0.13 + f.open * 0.09, spread * 0.96 + bias];
    const back = [-0.87, 0],
      path = [];
    for (let j = 0; j <= 64; j++) {
      const p =
        j < 32
          ? cubic(back, [-0.51, -1.06 + spread], [0.92, -1.37 + spread], top, j / 32)
          : cubic(top, [0.89, 1.46 + spread], [-0.59, 1.21 + spread], back, j / 32 - 1);
      const seam = Math.exp(-(((j - 31) / 4) ** 2)) * (0.06 + f.open * 0.13);
      path.push(map([p[0] - seam, p[1] * ratio * (i === 1 ? 0.73 : f.stage === 'closed' ? 0.75 : 1)]));
    }
    lobes.push({ id: f.id + '-' + i, path, ink: 0.89, tip: map(top) });
  }
  return lobes;
}

export {
  PI,
  TAU,
  add,
  sub,
  mul,
  mix,
  clamp,
  smooth,
  unit,
  normal,
  polar,
  deg,
  cubic,
  noise,
  hash,
  randomFor,
  edge,
};
