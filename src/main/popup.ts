import { WebContentsView, type BrowserWindow } from 'electron';
import type { Rect } from '../shared/types';

const TOKEN = 'zpop';

/**
 * A small floating view above the pages (tab previews, the tab switcher, the mini player).
 * It gets no preload and no Node; a click on [data-a] is reported back through the console.
 */
export class Popup {
  private view: WebContentsView | null = null;
  private onAction: (a: string) => void = () => {};
  private idle: NodeJS.Timeout | undefined;
  kind = '';

  constructor(private win: BrowserWindow) {}

  show(kind: string, body: string, bounds: Rect, onAction: (a: string) => void = () => {}): void {
    clearTimeout(this.idle);
    if (!this.view) {
      this.view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
      this.view.setBackgroundColor('#00000000');
      const wc = this.view.webContents;
      wc.on('console-message', e => {
        const msg = String((e as { message?: string }).message ?? '');
        if (msg.startsWith(TOKEN + ':')) this.onAction(msg.slice(TOKEN.length + 1));
      });
      wc.on('will-navigate', e => e.preventDefault());
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    }
    this.kind = kind;
    this.onAction = onAction;
    const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:">
<style>*{box-sizing:border-box;margin:0;padding:0}body{font:12px 'Segoe UI',sans-serif;color:#f3f4f6;overflow:hidden;user-select:none}
.box{height:100vh;background:#20232a;border:1px solid #3b3f4a;border-radius:12px;padding:8px;overflow:auto}
img{display:block;max-width:100%;border-radius:8px}.t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}.u{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#9ca3af}
button{font:inherit;color:inherit;background:#2f333d;border:0;border-radius:8px;padding:5px 9px;cursor:pointer}button:hover{background:#454a57}
.row{display:flex;align-items:center;gap:6px;padding:4px 0}.row .t{flex:1}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.card{border:2px solid transparent;border-radius:10px;padding:6px;cursor:pointer}.card.sel{border-color:#818cf8;background:#2f333d}.card .ph{height:104px;border-radius:8px;background:#2f333d;overflow:hidden;margin-bottom:5px}</style>
<div class="box">${body}</div>
<script>addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)console.log('${TOKEN}:'+b.dataset.a)})</script>`;
    this.view.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {});
    const [w, h] = this.win.getContentSize();
    const width = Math.min(bounds.width, w - 8);
    const height = Math.min(bounds.height, h - 8);
    this.view.setBounds({ x: Math.round(Math.max(4, Math.min(bounds.x, w - width - 4))), y: Math.round(Math.max(4, Math.min(bounds.y, h - height - 4))), width, height });
    this.win.contentView.addChildView(this.view); // re-adding puts it on top
  }

  get visible(): boolean {
    return !!this.kind;
  }

  hide(kind?: string): void {
    if (!this.view || !this.kind || (kind && kind !== this.kind)) return;
    this.kind = '';
    this.win.contentView.removeChildView(this.view);
    // The view is a process of its own; it is not kept for the next time it may be needed.
    this.idle = setTimeout(() => this.destroy(), 60_000).unref();
  }

  destroy(): void {
    clearTimeout(this.idle);
    this.kind = '';
    if (this.view && !this.view.webContents.isDestroyed()) this.view.webContents.close();
    this.view = null;
  }
}

export const escHtml = (s: string): string => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
