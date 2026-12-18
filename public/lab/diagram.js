const $ = s => document.querySelector(s);
const diagram = $('#anatomy');
const steps = [...diagram.querySelectorAll('li button')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const play = $('#play-path');
const all = $('#see-all');
let timer, current = -1;

// Draw symbolic networks. Their nodes indicate a learned function, not a layer count.
function net(el, sizes) {
  const layers = sizes.map((n,j) => Array.from({length:n}, (_,i) => [(i-(n-1)/2)*18,19-19*j]));
  const lines = layers.slice(1).map((layer,j) => layer.map(([x,y]) => layers[j].map(([a,b]) => `M${a} ${b}L${x} ${y}`).join('')).join('')).join('');
  el.innerHTML = `<path d="${lines}" opacity=".55" fill="none" stroke="currentColor"/>` +
    layers.flat().map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5.1" fill="#201737" stroke="currentColor" stroke-width="1.7"/>`).join('');
}
net($('#encoder-glyph .nodes'),[6,4,3]);
net($('.predictor .nodes'),[4,3,4]);

function show(i) {
  current = i;
  diagram.dataset.step = i;
  steps.forEach((b,j) => {
    b.setAttribute('aria-pressed',j===i);
    b.closest('li').classList.toggle('highlight',j===i);
  });
  all.setAttribute('aria-pressed',i===-1);
  for (const g of diagram.querySelectorAll('[data-part]')) {
    const k = Number(g.dataset.part);
    const active = k===i || i===3 || (i===4 && k!==2);
    g.style.opacity = i===-1 || active ? 1 : k<i ? .56 : .17;
    if (!active || reduced.matches || i===4) continue;
    for (const p of g.querySelectorAll('.flow')) {
      const n = p.getTotalLength();
      p.animate([{strokeDasharray:`${n} ${n}`,strokeDashoffset:n},{strokeDasharray:`${n} ${n}`,strokeDashoffset:0}],{duration:900,easing:'ease-out'});
    }
  }
  if (i===4 && !reduced.matches) {
    for (const p of diagram.querySelectorAll('.grad')) p.animate([{strokeDashoffset:66},{strokeDashoffset:0}],{duration:1100,iterations:2});
  }
}
function pause() {
  clearInterval(timer); timer = null;
  play.textContent = current===4 ? '↻ Replay' : '▶ Play the steps';
}
function select(i) {
  show(i);
  pause();
  if (i !== -1 && matchMedia('(max-width:690px)').matches && diagram.getBoundingClientRect().top < -12) {
    diagram.scrollIntoView({block:'start', behavior:reduced.matches ? 'instant' : 'smooth'});
  }
}
steps.forEach((b,i) => {
  b.closest('li').dataset.number = i+1;
  b.onclick = () => select(i===current ? -1 : i);
  b.nextElementSibling.onclick = () => select(i);
});
all.onclick = () => select(-1);
$('#prev-step').onclick = () => select(current<=0 ? 4 : current-1);
$('#next-step').onclick = () => select((current+1)%5);
play.onclick = () => {
  if (timer) { pause(); return; }
  select(current<0 || current===4 ? 0 : current+1);
  play.textContent = 'Ⅱ Pause';
  timer = setInterval(() => {
    if (current===4) return select(-1);
    show(current+1);
  },4900);
};
document.addEventListener('visibilitychange',() => {if (document.hidden) pause();});
show(-1);

let sample=0, bird=false;
function develop() {
  const picture = $('#decoder');
  picture.style.setProperty('--sheet',`url('/${bird?'bird':'watch'}.jpg')`);
  picture.style.setProperty('--offset',`${40+sample*20}%`);
  $('#sample-title').textContent = `Decoder sample ${sample+1}`;
  $('#subject').textContent = bird ? 'Back to the watch →' : 'Try the bird →';
  for (const [i,label] of ['Masked input',`Decoder sample ${sample+1} of 4`,'Original photograph'].entries()) {
    const crop = picture.querySelectorAll('.crop')[i];
    crop.setAttribute('role','img');
    crop.setAttribute('aria-label',`${label}: ${bird?'a black and white bird on a wire':'a stopwatch with a metal rim'}`);
  }
}
$('#resample').onclick = () => {sample=(sample+1)%4;develop();};
$('#subject').onclick = () => {bird=!bird;sample=0;develop();};
develop();
