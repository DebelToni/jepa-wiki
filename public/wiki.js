const $ = selector => document.querySelector(selector);
const slides = [
  ['watch', 'The dial survives. Can you still tell the time?'],
  ['bird', 'Look at the wing. How much white is there in each version?'],
  ['car', 'The car stays red. Watch what happens to the street behind it.'],
  ['burger', 'Did you order yours with cheese?'],
  ['husky', 'Follow the line of the dog’s belly across the four pictures.'],
  ['lemons', 'When life gives you lemons, the decoder sometimes gives you oranges.'],
  ['bridge', 'The viaduct disappears into the trees.'],
  ['terrier', 'Notice how much the colour of the fur changes.']
];
let slide = 0;
function advance(direction) {
  slide = (slide + direction + slides.length) % slides.length;
  const [name, note] = slides[slide];
  $('#strip').src = $('#samples').src = `${name}.jpg`;
  $('#strip').alt = `${name}: original and masked context`;
  $('#samples').alt = `Four decoded samples for the ${name}`;
  $('#observation').textContent = note;
  $('#position').textContent = `${slide + 1} of ${slides.length}`;
}
$('#prev').onclick = () => advance(-1);
$('#next').onclick = () => advance(1);

const player = $('#player');
const films = [...document.querySelectorAll('[data-film]')];
const demos = [...document.querySelectorAll('#show nav a')];
function openMedia() {
  const film = films.find(link => link.hash === location.hash);
  const demo = demos.find(link => link.hash === location.hash);
  player.querySelector('iframe')?.remove();
  player.hidden = !film;
  for (const clip of document.querySelectorAll('video')) clip.pause();
  if (film) {
    $('#notes').href = `/talks/${film.dataset.film}/`;
    const beginning = $('#begin');
    beginning.hidden = !film.dataset.start;
    if (film.dataset.start) beginning.href = films.find(link => !link.dataset.start && link.dataset.film === film.dataset.film).hash;
    const frame = document.createElement('iframe');
    frame.title = $('#player h2').textContent = film.hash === '#planner' ? 'Welch Labs: CEM at 27:20' : film.textContent;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `https://www.youtube-nocookie.com/embed/${film.dataset.film}?playsinline=1&autoplay=1&start=${film.dataset.start || 0}`;
    player.append(frame);
    player.scrollIntoView({block: 'center'});
  } else if (demo) {
    for (const link of demos) {
      $(link.hash).hidden = link !== demo;
      link.setAttribute('aria-current', String(link === demo));
    }
    const clip = $(demo.hash).querySelector('video');
    if (clip) {
      clip.currentTime = 0;
      clip.play().catch(() => { /* Native controls remain available if autoplay is blocked. */ });
    }
    $('#show').scrollIntoView({block: 'start'});
  } else if (location.hash === '#directory') {
    $('#directory').scrollIntoView();
  }
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash) {
    event.preventDefault();
    (films.includes(link) ? player : $('#show')).scrollIntoView();
  }
});
window.addEventListener('hashchange', openMedia);
openMedia();
