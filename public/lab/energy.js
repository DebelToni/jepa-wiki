const $ = selector => document.querySelector('#energy ' + selector);
const buttons = document.querySelectorAll('#energy [data-rule]');
const slider = $('#candidate');
const rules = {
  point: {nearest: () => 0.8, note: 'One minimum, at the mean. It lies between the two stations.'},
  two: {nearest: t => t < 0 ? -1 : 1, note: 'Two minima. Either station fits, but the code halfway between them does not.'},
  copy: {nearest: t => t, note: 'Zero everywhere. A free hidden choice can copy the answer, even a code never seen in training.'},
};
let rule;
const x = t => 259 + t * 219;
const y = t => 130 - 29 * (t - rule.nearest(t)) ** 2;
const fmt = n => String(+n.toFixed(4)).replace('-', '−');
function probe() {
  const t = slider.valueAsNumber / 100;
  const guess = rule.nearest(t);
  slider.setAttribute('aria-valuetext', fmt(t));
  for (const attr of ['x1','x2']) $('#probe').setAttribute(attr, x(t));
  $('#pin').setAttribute('cx', x(t));
  $('#pin').setAttribute('cy', y(t));
  $('#bill').textContent = `(${fmt(t)} ${guess < 0 ? '+' : '−'} ${fmt(Math.abs(guess))})² = ${fmt((t - guess) ** 2)}`;
}
function choose(button) {
  rule = rules[button.dataset.rule];
  buttons.forEach(b => b.setAttribute('aria-pressed', b === button));
  $('#rule-text').textContent = rule.note;
  const points = Array.from({length: 201}, (_,i) => {
    const t = (i - 100) / 100;
    return `${x(t).toFixed(2)},${y(t).toFixed(3)}`;
  });
  $('#bowl').setAttribute('d','M' + points.join('L'));
  probe();
}
buttons.forEach(b => b.onclick = () => choose(b));
slider.oninput = probe;
choose(buttons[0]);
