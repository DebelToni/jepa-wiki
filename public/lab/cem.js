// Replays recorded LeWorldModel searches. All drawn coordinates are MuJoCo mm.
(async () => {
  const panel = document.querySelector('#search-replay');
  const response = await fetch('/lab/cem.json');
  if (!response.ok) throw new Error(`CEM data: HTTP ${response.status}`);
  const data = await response.json();
  const goals = [...panel.querySelectorAll('#goals button')];
  const rounds = [...panel.querySelectorAll('#rounds button:not(#play-search)')];
  const play = panel.querySelector('#play-search');
  const paths = panel.querySelector('#paths');
  const move = panel.querySelector('#move');
  const takeaway = panel.querySelector('#takeaway');
  const finding = panel.querySelector('#finding');
  const notes = {
    5: 'Try Low, round two. How does the planner miss a goal within reach?',
    3: 'The second round misses by more than the first. Each round draws a fresh batch.',
    19: 'After round two, the embedding score improves while the fingertip drifts farther away.',
    0: 'The goal is below the pivot. Watch how the search narrows above it.'
  };
  let search = data[0];
  let frame;
  function shape(parent, tag, attrs) {
    const node = document.createElementNS(parent.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }
  function arm(svg, pose, style) {
    const group = shape(svg, 'g', {class: style});
    const links = shape(group, 'polyline', {'stroke-width': 14});
    const tip = shape(group, 'circle', {r: 12, 'stroke-width': 6});
    function update([x, y, u, v]) {
      links.setAttribute('points', `0,0 ${x},${-y} ${u},${-v}`);
      tip.setAttribute('cx', u);
      tip.setAttribute('cy', -v);
    }
    update(pose);
    return update;
  }
  function trace(svg, points, style) {
    shape(svg, 'polyline', {class: style, points: points.map(([x, y]) => `${x},${-y}`).join(' ')});
  }
  function draw(index) {
    const {best, paths: samples, miss: distance, mse} = search.rounds[index];
    rounds.forEach((b, i) => b.setAttribute('aria-pressed', i === index));
    goals.forEach(b => b.setAttribute('aria-pressed', Number(b.value) === search.goal));
    paths.replaceChildren();
    move.replaceChildren();
    // The exported paths are already sorted by the model's predicted cost.
    for (let i = samples.length - 1; i >= 0; --i) trace(paths, samples[i], i < 8 ? 'elite' : 'sample');
    const rejected = search.goal === 0 && index === 1;
    if (rejected) trace(paths, samples.at(-1), 'rejected');
    arm(paths, best[0], 'actual');
    trace(move, best.map(p => p.slice(2)), 'elite');
    const update = arm(move, best.at(-1), 'actual');
    for (const svg of [paths, move]) {
      arm(svg, search.target, 'target');
      shape(svg, 'circle', {r: 10, fill: '#241339'});
    }
    const error = `${(distance / 10).toFixed(1)} cm`;
    finding.textContent = `Embedding MSE: ${mse.toPrecision(3)} · Miss: ${error}`;
    takeaway.textContent = rejected
      ? 'The orange path gets closest, just 7 cm away. The model ranks it last out of 64.'
      : notes[search.goal];
    return time => update(best[Math.min(best.length - 1, Math.floor(time / 40))]);
  }
  let animate;
  function stop() {
    cancelAnimationFrame(frame);
    frame = undefined;
    animate?.(1000);
    animate = undefined;
    play.textContent = 'Play all';
  }
  goals.forEach(button => button.onclick = () => {
    stop();
    search = data.find(d => d.goal === Number(button.value));
    draw(0);
  });
  rounds.forEach((button, i) => button.onclick = () => { stop(); draw(i); });
  play.onclick = () => {
    if (frame !== undefined) { stop(); return; }
    play.textContent = 'Stop';
    const start = performance.now();
    let index = -1;
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const current = Math.min(rounds.length - 1, Math.floor(elapsed / 1600));
      if (current !== index) {
        index = current;
        animate = draw(index);
      }
      animate(elapsed - index * 1600);
      if (elapsed < (rounds.length - 1) * 1600 + 1000) frame = requestAnimationFrame(tick);
      else stop();
    }
    frame = requestAnimationFrame(tick);
  };
  window.addEventListener('hashchange', stop);
  draw(0);
  panel.hidden = false;
})().catch(error => {
  document.querySelector('#search-replay').replaceWith('Search replay unavailable.');
  console.error(error);
});
