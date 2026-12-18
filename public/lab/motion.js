import {picker, color, load, mount} from './grids.js';

const $ = selector => document.querySelector('#planner ' + selector);
const presets = document.querySelectorAll('#planner [data-goal]');
const metric = $('#cost');
const key = c => String.fromCharCode(65 + c.col) + (1 + c.row);
const cm = value => `${(value * 100).toFixed(2)} cm`;
const mse = value => value > 0 && value < .0005 ? '<0.001' : value.toFixed(3);
const tip = ([x,y]) => `fingertip x ${(100*x).toFixed(2)}, y ${(100*y).toFixed(2)} cm`;

async function start() {
  const {atlas, grid, cells, history, scores, examples, method} = await load('/lab/motion.json');
  const sheet = new Image();
  sheet.src = '/lab/' + atlas.path;
  await sheet.decode();
  function draw(canvas, tile, alt) {
    const {tileWidth:w, tileHeight:h, columns:n} = atlas;
    canvas.getContext('2d').drawImage(sheet,tile % n * w,Math.floor(tile / n) * h,w,h,0,0,w,h);
    canvas.setAttribute('aria-label',alt);
  }
  draw($('#start-arm'),history.at(-1),`Start: ${tip(method.presentFingertipXY)}`);
  const stepSeconds = method.dmControlSecondsPerStep * method.dmControlStepsPerCommand * method.rawCommandsPerBlock;
  const strip = cells[0].frameTiles.map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = atlas.tileWidth;
    canvas.height = atlas.tileHeight;
    canvas.setAttribute('role','img');
    $('#sequence').append(canvas);
    return canvas;
  });
  const map = picker($('#plans'),grid.rows,grid.cols,inspect);
  let goal, choice, selected, order;
  function target(id) {
    goal = id;
    const c = cells[id];
    draw($('#goal-arm'),c.tile,`Goal ${key(c)}: ${tip(c.fingertipXY)}`);
    $('#goal-title').textContent = `Goal ${key(c)}`;
    presets.forEach(b => b.setAttribute('aria-pressed',examples[b.dataset.goal].goalId === goal));
    metric.value = 'predictedMSE';
    recolor();
    choice = order[0];
    $('#pick').textContent = `Model: ${key(cells[choice])}`;
    $('#truth').textContent = `Exact: ${key(c)}`;
    inspect(choice);
  }
  function recolor() {
    const values = scores[metric.value].map(row => row[goal]);
    order = cells.map(c => c.id).sort((a,b) => values[a] - values[b]);
    const min = values[order[0]], max = values[order.at(-1)];
    const format = metric.value === 'fingertipDistance' ? cm : mse;
    map.buttons.forEach((b,i) => {
      const val = values[i];
      const f = (val - min) / (max - min);
      b.style.backgroundColor = color(f);
      b.style.color = f < .462 ? 'white' : 'black';
      b.textContent = key(cells[i]);
      b.title = `${b.textContent}: ${format(val)}`;
      b.setAttribute('aria-label',b.title);
    });
    $('#low').textContent = `${format(min)} · closer`;
    $('#high').textContent = `${format(max)} · farther`;
  }
  function inspect(i) {
    selected = i;
    const c = cells[i];
    map.mark(selected);
    $('#result-title').textContent = `Result ${key(c)}`;
    draw($('#result-arm'),c.tile,`Plan ${key(c)}: ${tip(c.fingertipXY)}`);
    strip.forEach((el,j) => draw(el,c.frameTiles[j],`Simulator, plan ${key(c)} after ${((j+1)*stepSeconds).toFixed(1)} seconds`));
    const distance = cm(scores.fingertipDistance[i][goal]);
    const label = ['predicted cost','encoded outcome cost','fingertip miss'][metric.selectedIndex];
    $('#plan-result').textContent = `${key(c)} ranks ${order.indexOf(i)+1} of 49 by ${label}. ` +
      (i === goal ? 'It reproduces the goal.' : `Fingertip miss: ${distance}.`);
    $('#bias').textContent = [grid.xValues[c.col],grid.yValues[c.row]].map(n => n.toFixed(2)).join(' / ');
    $('#pred-cost').textContent = mse(scores.predictedMSE[i][goal]);
    $('#obs-cost').textContent = mse(scores.oracleMSE[i][goal]);
    $('#cm').textContent = distance;
    $('#pick').setAttribute('aria-pressed',choice === i);
    $('#truth').setAttribute('aria-pressed',goal === i);
  }
  $('#new-goal').onclick = () => target(selected);
  $('#pick').onclick = () => inspect(choice);
  $('#truth').onclick = () => inspect(goal);
  metric.onchange = () => { recolor(); inspect(selected); };
  presets.forEach(b => b.onclick = () => target(examples[b.dataset.goal].goalId));
  target(examples.mismatch.goalId);
}
mount('planner', start);
