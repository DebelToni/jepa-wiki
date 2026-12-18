import {initial, trip, train, steps} from './model.mjs';

const $ = selector => document.querySelector(selector);
const signed = n => (n > 0 ? '+' : '') + String(n).replace('-', '−');

function wireTrip() {
  const lamp = $('#count-lamp');
  let station = 1, light = 1;
  function update() {
    const model = {...initial, b: lamp.checked ? initial.b : 0};
    const sample = trip(model, [-1, 1], [station, light]);
    const where = station === 1 ? 'East' : 'West';
    const state = light === 1 ? 'on' : 'off';
    const frame = $('#next-frame');
    frame.src = `/lab/${where.toLowerCase()}-${state}.png`;
    frame.alt = `${where} station, lamp ${state}.`;
    $('#station').textContent = where;
    $('#lamp').textContent = `Lamp ${state}`;
    $('#station').setAttribute('aria-label',`${where}. Switch next station`);
    $('#lamp').setAttribute('aria-label',`Lamp ${state}. Switch next lamp`);
    $('#next-bits').textContent = `(${signed(station)}, ${signed(light)})`;
    const sum = (s, l, z) => `${signed(s)} ${l > 0 ? '+' : '−'} ${lamp.checked ? '½' : '0'} = ${signed(z)}`;
    $('#zx').textContent = sum(-1, 1, sample.context);
    $('#zy').textContent = sum(station, light, sample.target);
    $('#guess').textContent = signed(sample.prediction);
    $('#answer').textContent = signed(sample.target);
    const {prediction, target, loss} = sample;
    $('#error').textContent = `Squared error: (${prediction} ${target < 0 ? '+' : '−'} ${Math.abs(target)})² = ${loss}`;
    $('#error').classList.toggle('exact', loss === 0);
  }
  $('#station').onclick = () => { station *= -1; update(); };
  $('#lamp').onclick = () => { light *= -1; update(); };
  lamp.onchange = update;
  $('#trip-reset').onclick = () => { station = light = 1; lamp.checked = true; update(); };
  update();
}

const recipes = {
  plain: {penalty: 0, flips: false, setup: 'A coin sets the next lamp. Minimize only prediction loss.', note: 'All four dots converge on zero. There is no cost for shrinking the answer key.'},
  spread: {penalty: 2, flips: false, setup:'Same trips. Add a penalty for variance away from one across the four inputs.', note: 'The two west dots approach one value and the two east dots another. The lamp barely moves the code.'},
  blink: {penalty: 2, flips: true, setup:'Same variance penalty. Instead of a coin toss, the lamp flips on every trip.', note: 'Both lit lamps approach the same value, regardless of station. Now the encoder is learning a lamp detector.'},
};
const fixed = n => n.toFixed(3).replace('-', '−');
function wireTraining() {
  const slider = $('#iteration');
  const run = $('#run');
  const modes = document.querySelectorAll('[data-mode]');
  const rows = [...document.querySelectorAll('#tracks > div')];
  const weights = document.querySelectorAll('.weights samp');
  const metrics = document.querySelectorAll('.trace samp');
  const keys = ['variance','prediction','total'];
  const tips = keys.map(key => {
    const path = $(`.trace path.${key}`);
    const tip = document.createElementNS('http://www.w3.org/2000/svg','circle');
    tip.setAttribute('r',3.3);
    tip.setAttribute('fill',getComputedStyle(path).stroke);
    path.parentNode.append(tip);
    return tip;
  });
  let mode, history, timer;
  function pause() {
    clearInterval(timer);
    timer = null;
    run.textContent = slider.valueAsNumber === steps ? '↻ Replay' : '▶ Train';
  }
  function show(step) {
    slider.value = step;
    $('.transport samp').textContent = step;
    $('#step').disabled = step === steps;
    const {a, b, v} = history[step];
    const code = [-a-b, -a+b, a-b, a+b];
    rows.forEach((row, i) => {
      row.querySelector('i').style.left = `${50 + code[i] * 100 / 3}%`;
      row.querySelector('samp').textContent = (code[i] > 0 ? '+' : '') + fixed(code[i]);
    });
    [a, b, v].forEach((value,i) => { weights[i].textContent = fixed(value); });
    const x = step * 450 / steps;
    const marker = $('.trace line');
    marker.setAttribute('x1',x);
    marker.setAttribute('x2',x);
    keys.forEach((key,i) => {
      metrics[i].textContent = fixed(history[step][key]);
      const points = history.slice(0, step+1).map((state,j) => `${j * 450 / steps},${(99 - 70 * state[key]).toFixed(2)}`);
      $(`.trace path.${key}`).setAttribute('d','M' + points.join('L'));
      const tip = tips[i];
      tip.setAttribute('cx',x);
      tip.setAttribute('cy',99-70*history[step][key]);
    });
    if (!timer || step === steps) pause();
    const message = step < 12 ? recipes[mode].setup : recipes[mode].note;
    if ($('#dispatch').textContent !== message) $('#dispatch').textContent = message;
  }
  function select(next) {
    pause();
    mode = next;
    const {penalty, flips} = recipes[mode];
    history = train(penalty, flips);
    modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    show(slider.valueAsNumber);
  }
  modes.forEach(b => b.onclick = () => select(b.dataset.mode));
  slider.oninput = () => { pause(); show(slider.valueAsNumber); };
  $('#restart').onclick = () => { pause(); show(0); };
  $('#step').onclick = () => { pause(); show(slider.valueAsNumber + 1); };
  run.onclick = () => {
    if (timer) return pause();
    if (slider.valueAsNumber === steps) show(0);
    run.textContent = 'Ⅱ Pause';
    timer = setInterval(() => show(slider.valueAsNumber + 1), 40);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  select('plain');
}
wireTrip();
wireTraining();
