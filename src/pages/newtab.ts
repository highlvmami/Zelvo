import { boot, onSettings, $ } from './common';
import { applyBackground } from '../shared/background';
import { icon } from '../shared/icons';
import { resolveInput } from '../shared/url';

$('.sicon').innerHTML = icon('search', 20);
onSettings(s => applyBackground($('#bg'), s));
$('#search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $<HTMLInputElement>('#q').value.trim();
  if (q) location.href = resolveInput(q).url;
});
boot();
