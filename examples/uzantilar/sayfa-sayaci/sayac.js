const words = (document.querySelector('#mw-content-text') || document.body).innerText.split(/\s+/).filter(Boolean).length;
const badge = document.createElement('div');
badge.id = 'zelvo-word-count';
badge.textContent = `${words.toLocaleString()} kelime`;
document.body.append(badge);
