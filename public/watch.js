const frame = document.querySelector('iframe');
const playerURL = frame?.src;
function play() {
  const offset = location.hash ? location.hash.slice(3) : new URLSearchParams(location.search).get('t');
  const chapter = /^\d+$/.test(offset) && document.querySelector(`.chapters a[href$="#t=${offset}"]`);
  document.querySelector('#restart').hidden = !chapter;
  if (chapter) {
    frame.src = `${playerURL}&autoplay=1&start=${offset}`;
    frame.scrollIntoView({block: 'center'});
  } else if (frame.src !== playerURL) {
    frame.src = playerURL;
  }
}
if (frame) {
  window.addEventListener('hashchange', play);
  document.querySelector('.chapters').addEventListener('click', event => {
    if (event.target.closest('a')?.hash === location.hash) play();
  });
  play();
}
