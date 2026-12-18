import {load, mount} from './grids.js';

const sheetURL = path => `/lab/${path}`;
const idOf = cell => String.fromCharCode(65 + cell.col) + (1 + cell.row);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

function bitmap(w, h) {
  return Object.assign(document.createElement('canvas'), {width: w, height: h});
}

// The atlas camera is fixed. Keep the original sampling and color-key the blue floor;
// a second tint only separates overlapping runs. Locate the orange tip in the same pixels.
function tileFrom(sheet, atlas, n) {
  const {tileWidth: w, tileHeight: h, columns} = atlas;
  const arm = bitmap(w, h), mint = bitmap(w, h);
  const ctx = arm.getContext('2d', {willReadFrequently: true, colorSpace: 'srgb'});
  ctx.drawImage(sheet, n % columns * w, Math.floor(n / columns) * h, w, h, 0, 0, w, h);
  const original = ctx.getImageData(0, 0, w, h);
  const cool = ctx.createImageData(w, h);
  let sx = 0, sy = 0, count = 0;
  for (let i = 0; i < original.data.length; i += 4) {
    const [r, g, b] = original.data.subarray(i, i + 3);
    // The orange fingertip material has half as much blue as green. The amber links don't.
    if (r > 140 && r > 1.3 * g && Math.abs(g - 2 * b) <= 2) {
      sx += (i / 4) % w + .5;
      sy += Math.floor(i / 4 / w) + .5;
      count++;
    }
    const warm = smooth(-32, 24, r - b);
    const pivot = smooth(142, 225, g) * smooth(108, 173, r) * smooth(-24, -4, g - b);
    const alpha = Math.round(255 * Math.max(warm, r < b ? pivot : 0));
    const light = clamp((g - 100) / 155, 0, 1);
    original.data[i + 3] = alpha;
    cool.data[i] = 38 + 136 * light;
    cool.data[i + 1] = 110 + 138 * light;
    cool.data[i + 2] = 99 + 131 * light;
    cool.data[i + 3] = alpha;
  }
  if (!count) throw new Error(`Could not locate Reacher fingertip in atlas tile ${n}`);
  ctx.putImageData(original, 0, 0);
  mint.getContext('2d').putImageData(cool, 0, 0);
  return {arm, mint, tip: [sx / count, sy / count], matte: original};
}

// A lavender silhouette and its thin contour come from the goal tile's own
// matte, at exactly the same origin and scale as the moving render.
function ghostFrom({matte}) {
  const {width: w, height: h, data} = matte;
  const ghost = bitmap(w, h), ctx = ghost.getContext('2d');
  const image = ctx.createImageData(w, h);
  const alphaAt = (x, y) => data[(y * w + x) * 4 + 3];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const a = alphaAt(x, y);
      const outer = Math.max(a, alphaAt(x - 1, y), alphaAt(x + 1, y), alphaAt(x, y - 1), alphaAt(x, y + 1));
      if (!outer) continue;
      const i = (y * w + x) * 4;
      image.data.set([197, 172, 241, Math.max(a * .20, (outer - a) * .68)], i);
    }
  }
  ctx.putImageData(image, 0, 0);
  return ghost;
}

async function start(root) {
  const $ = sel => root.querySelector(sel);
  const all = sel => Array.from(root.querySelectorAll(sel));
  const {atlas, cells, history, scores, examples, method} = await load('/lab/motion.json');
  const sheet = new Image();
  sheet.src = sheetURL(atlas.path);
  await sheet.decode();
  const stage = $('.mp-stage'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  const slider = $('.mp-scrub input'), play = $('.mp-play'), clock = $('.mp-time');
  const goalLabel = $('.mp-goal-label'), missLabel = $('.mp-miss-label');
  const order = $('.mp-order'), cards = all('.mp-rank');
  const goalButtons = all('[data-goal]'), modeButtons = all('[data-score]');
  const reduction = matchMedia('(prefers-reduced-motion: reduce)');
  const last = method.plannedBlocks;
  const blockTime = method.dmControlSecondsPerStep * method.dmControlStepsPerCommand * method.rawCommandsPerBlock;
  const beat = blockTime * 1000 * 1.5;
  const cache = new Map();
  function record(n) {
    if (!cache.has(n)) cache.set(n, tileFrom(sheet, atlas, n));
    return cache.get(n);
  }
  function rollout(cell) {
    return [history.at(-1), ...cell.frameTiles].map(record);
  }

  const GOLD = '#ffdb42', MINT = '#91e8d5', LAVENDER = '#c5acf1';
  let goal, pick, model, exact, ghost, step, metric, winner, timer;
  slider.max = last;

  function stroke(points, color, width = 1, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function mark([x, y], radius, color, outline = false) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (outline) {
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  function paint() {
    const {width: w, height: h} = stage.getBoundingClientRect();
    if (!w || !h || !exact) return;
    const dpr = devicePixelRatio || 1;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const scale = h / 132, ox = w / 2 - 132 * scale, oy = h / 2 - 89 * scale;
    const project = ([x, y]) => [ox + x * scale, oy + y * scale];
    const sprite = image => ctx.drawImage(image, ox, oy, atlas.tileWidth * scale, atlas.tileHeight * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const [axisX, axisY] = project([112, 112]);
    stroke([[axisX, 15], [axisX, h - 15]], '#c5acf126');
    stroke([[w * .085, axisY], [w * .915, axisY]], '#c5acf126');
    sprite(ghost);
    const trace = (run, color, dash) => {
      const pts = run.slice(0, step + 1).map(frame => project(frame.tip));
      stroke(pts, color + 'b8', 1.4, dash);
      for (const pt of pts.slice(0, -1)) mark(pt, 1.65, color);
    };
    if (pick !== goal) trace(model, GOLD, []);
    trace(exact, MINT, [3, 3]);
    if (step === 0) {
      sprite(exact[step].arm);
    } else {
      sprite(exact[step].mint);
      if (pick !== goal) sprite(model[step].arm);
    }

    const target = project(exact[last].tip);
    const [tx, ty] = target;
    const finished = step === last;
    const endMiss = finished && pick !== goal;
    if (endMiss) {
      const end = project(model[last].tip);
      stroke([target, end], '#f4e3fa88', 1, [1.5, 3]);
      const x = end[0] + Math.max(29, w * .105), y = end[1] - 13;
      stroke([[end[0] + 8, end[1]], [x - 16, y], [x - 5, y]], GOLD + 'aa');
      missLabel.style.left = `${x}px`;
      missLabel.style.top = `${y}px`;
    }
    missLabel.hidden = !endMiss;
    mark(target, Math.max(7, scale * 4.55), LAVENDER, true);
    if (finished) mark(project((winner === goal ? exact : model)[last].tip), Math.max(11, scale * 6.7), winner === goal ? MINT : GOLD, true);

    const x = tx - Math.max(37, w * .15), y = clamp(ty - 14, 23, h - 20);
    stroke([[x + 5, y], [x + 19, y], [tx - Math.max(10, scale * 5), ty]], LAVENDER + 'bb');
    goalLabel.style.left = `${x}px`;
    goalLabel.style.top = `${y}px`;
  }

  function seek(next) {
    step = next;
    slider.value = next;
    const seconds = (next * blockTime).toFixed(1);
    slider.setAttribute('aria-valuetext', next === 0 ? 'Start, 0 seconds' : `Step ${next} of ${last}, ${seconds} seconds`);
    clock.textContent = `${seconds} s`;
    paint();
  }
  function playLabel(isPlaying) {
    play.children[0].textContent = isPlaying ? 'Ⅱ' : '▶';
    play.children[1].textContent = isPlaying ? 'Pause' : step === last ? 'Replay' : 'Play';
  }
  function pause() {
    clearInterval(timer);
    timer = undefined;
    playLabel(false);
  }
  play.onclick = () => {
    if (timer !== undefined) return pause();
    if (step === last) seek(0);
    playLabel(true);
    timer = setInterval(() => {
      seek(step + 1);
      if (step === last) pause();
    }, beat);
  };
  slider.oninput = () => { seek(Number(slider.value)); pause(); };

  function rank(nextMetric, animate = true) {
    metric = nextMetric;
    const values = scores[metric];
    winner = values[pick][goal] < values[goal][goal] ? pick : goal;
    const pair = pick !== goal;
    const ranked = winner === pick || !pair ? cards : [cards[1], cards[0]];
    const motion = animate && pair && !reduction.matches;
    const previous = motion && cards.map(el => el.getBoundingClientRect().left);
    cards.forEach(el => el.getAnimations().forEach(animation => animation.cancel()));
    modeButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.score === metric));
    order.append(...ranked);
    ranked.forEach((card, i) => {
      card.querySelector('.mp-place').textContent = pair ? (i ? 'Higher cost' : 'Lower cost') : 'Lowest cost';
    });
    if (motion) cards.forEach((el, i) => {
      const dx = previous[i] - el.getBoundingClientRect().left;
      if (Math.abs(dx) > 1) el.animate([{transform: `translateX(${dx}px)`, opacity: .8}, {transform: 'none', opacity: 1}], {
        duration: 310, easing: 'cubic-bezier(.2,.7,.25,1)',
      });
    });
    $('[data-ranking]').textContent = `${metric === 'predictedMSE' ? 'Forecast' : 'Actual outcome'}: ${idOf(cells[winner])} ${pair ? `costs less than ${idOf(cells[winner === pick ? goal : pick])}` : 'has the lowest cost'}.`;
    paint();
  }

  function target(preset) {
    goal = examples[preset].goalId;
    pick = cells.reduce((best, c) => scores.predictedMSE[c.id][goal] < scores.predictedMSE[best][goal] ? c.id : best, cells[0].id);
    model = rollout(cells[pick]);
    exact = rollout(cells[goal]);
    ghost = ghostFrom(exact[last]);
    const modelName = idOf(cells[pick]), goalName = idOf(cells[goal]);
    const pair = pick !== goal;
    goalButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.goal === preset));
    cards[0].querySelector('b').textContent = modelName;
    cards[1].querySelector('b').textContent = goalName;
    cards[0].querySelector('.mp-role').textContent = pair ? 'Model’s choice' : 'The model chose the plan that made the goal.';
    cards[1].hidden = !pair;
    order.toggleAttribute('data-single', !pair);
    missLabel.textContent = modelName;
    stage.setAttribute('aria-label', pair
      ? `Simulator runs from the same start. The model’s choice, ${modelName}, misses the goal. Plan ${goalName} reaches the lavender goal pose.`
      : `Simulator run. The model’s choice, ${modelName}, reaches the lavender goal pose.`);
    const table = $('.mp-precision tbody');
    table.replaceChildren();
    for (const id of new Set([pick, goal])) {
      const row = table.insertRow();
      const header = document.createElement('th');
      header.scope = 'row';
      header.textContent = idOf(cells[id]);
      row.append(header);
      for (const text of [scores.predictedMSE[id][goal].toFixed(3), scores.oracleMSE[id][goal].toFixed(3), `${(100 * scores.fingertipDistance[id][goal]).toFixed(2)} cm`]) {
        row.insertCell().textContent = text;
      }
    }
    step = last;
    pause();
    rank('predictedMSE', false);
    seek(last);
  }

  goalButtons.forEach(b => b.onclick = () => { if (b.getAttribute('aria-pressed') !== 'true') target(b.dataset.goal); });
  modeButtons.forEach(b => b.onclick = () => { if (metric !== b.dataset.score) rank(b.dataset.score); });
  target('mismatch');
  new ResizeObserver(paint).observe(stage);
}

const planner = document.getElementById('planner');
if (planner) mount('planner', () => start(planner));
