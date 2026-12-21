// C2: a filled-in GitHub form. Nothing is sent by Zelvo; the user reads the text and presses the button on GitHub.
export function reportUrl(tr: boolean, version: string, windows: string, chromium: string): string {
  const body = tr
    ? `**Ne oldu?**\n\n\n**Nasıl tekrarlanır?**\n1. \n2. \n\n**Ne olmasını bekliyordun?**\n\n\n---\nZelvo ${version}, Windows ${windows}, Chromium ${chromium}\n\n_Bu form herkese açıktır: şifre ya da kişisel bilgi yazma._`
    : `**What happened?**\n\n\n**How can it be repeated?**\n1. \n2. \n\n**What did you expect?**\n\n\n---\nZelvo ${version}, Windows ${windows}, Chromium ${chromium}\n\n_This form is public: do not write passwords or personal details._`;
  return 'https://github.com/highlvmami/Zelvo/issues/new?' + new URLSearchParams({ title: tr ? 'Sorun: ' : 'Problem: ', body }).toString();
}
