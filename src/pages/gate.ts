// The start window for sealed data. It has its own tiny API and none of Zelvo's page API.
interface Answer { ok: boolean; wait?: number }
declare const gate: { lang: () => Promise<string>; open: (pw: string) => Promise<Answer>; recover: (code: string) => Promise<Answer>; reset: () => Promise<boolean> };

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

(async () => {
  const tr = (await gate.lang()) === 'tr';
  const T = (a: string, b: string) => (tr ? a : b);
  document.documentElement.lang = tr ? 'tr' : 'en';
  el('h').textContent = T('Zelvo şifreni gir', 'Enter your Zelvo password');
  el<HTMLInputElement>('pw').placeholder = T('Şifre', 'Password');
  el('pw').setAttribute('aria-label', T('Şifre', 'Password'));
  el('code').setAttribute('aria-label', T('Kurtarma kodu', 'Recovery code'));
  el('go').textContent = T('Aç', 'Open');
  el('forgot').textContent = T('Şifremi unuttum', 'Forgot password');
  el('t').textContent = T('Kurtarma kodunu yaz: şifre ve şifreleme kalkar, verilerin durur.', 'Enter the recovery code: the password and the encryption are removed and your data stays.');
  el('rgo').textContent = T('Kurtar', 'Recover');
  el('reset').textContent = T("Zelvo'yu sıfırla (her şeyi sil)", 'Reset Zelvo (erase everything)');

  const submit = (form: string, input: string, call: (v: string) => Promise<Answer>, wrong: string) => el(form).addEventListener('submit', async e => {
    e.preventDefault();
    const box = el<HTMLInputElement>(input);
    const button = el(form).querySelector('button')!;
    if (!box.value || button.disabled) return;
    button.disabled = true;
    el('msg').textContent = '';
    const r = await call(box.value);
    if (r.ok) return;
    button.disabled = false;
    box.value = '';
    box.focus();
    el('msg').textContent = r.wait ? T(`Çok fazla deneme. ${r.wait} sn bekle.`, `Too many attempts. Wait ${r.wait} s.`) : wrong;
  });
  submit('open', 'pw', gate.open, T('Şifre yanlış.', 'Wrong password.'));
  submit('rec', 'code', gate.recover, T('Kurtarma kodu yanlış.', 'Wrong recovery code.'));
  el('forgot').addEventListener('click', () => {
    el('help').hidden = !el('help').hidden;
    if (!el('help').hidden) el('code').focus();
  });
  el('reset').addEventListener('click', () => gate.reset());
})();

export {};
