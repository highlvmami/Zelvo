import { boot, onSettings, L, $ } from './common';

const p = new URLSearchParams(location.search);
const code = Number(p.get('code'));
const url = p.get('url') ?? '';
onSettings(() => {
  const offline = code === -106 || code === -21;
  $('#title').textContent = L(offline ? 'offline' : 'pageLoadFailed');
  document.title = $('#title').textContent!;
  $('#url').textContent = url;
  $('#code').textContent = `${p.get('desc') ?? ''} (${code})`;
});
$('#retry').addEventListener('click', () => {
  if (/^https?:|^file:/.test(url)) location.replace(url);
});
boot();
