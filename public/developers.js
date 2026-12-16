const copy = document.querySelector('#copy');
if (navigator.clipboard?.writeText) {
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const prompt = document.querySelector('#prompt');
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      copy.textContent = 'Copied!';
    } catch {
      window.getSelection().selectAllChildren(prompt);
      copy.textContent = 'Select & copy';
    }
  });
}
