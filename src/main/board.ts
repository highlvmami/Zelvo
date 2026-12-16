import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';

// J5: research boards. Cards hold a note, a link or a quote and can be arranged freely.
export interface Card { id: string; text: string; url: string; title: string; color: number; x: number; y: number; createdAt: number }
export interface Board { id: string; name: string; cards: Card[] }

const clampPos = (n: unknown) => Math.max(0, Math.min(6000, Math.round(Number(n) || 0)));

class Boards extends EventEmitter {
  private store!: JsonStore<{ boards: Board[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'boards.json'), () => ({ boards: [] }), 600);
  }

  list(): Board[] {
    const d = this.store.get();
    if (!d.boards.length) d.boards.push({ id: crypto.randomUUID(), name: 'Pano 1', cards: [] });
    return d.boards;
  }

  private board(id: string): Board | undefined {
    return this.list().find(b => b.id === id);
  }

  private changed(): void {
    this.store.update(() => {});
    this.emit('change');
  }

  create(name: string): string {
    const b: Board = { id: crypto.randomUUID(), name: name.trim().slice(0, 60) || `Pano ${this.list().length + 1}`, cards: [] };
    this.list().push(b);
    this.changed();
    return b.id;
  }

  rename(id: string, name: string): void {
    const b = this.board(id);
    if (b && name.trim()) b.name = name.trim().slice(0, 60);
    this.changed();
  }

  remove(id: string): void {
    const d = this.store.get();
    d.boards = d.boards.filter(b => b.id !== id);
    this.changed();
  }

  /** Without a board id the card goes to the first board. New cards are laid out in a grid. */
  addCard(boardId: string, card: { text?: string; url?: string; title?: string }): string {
    const b = this.board(boardId) ?? this.list()[0];
    if (b.cards.length >= 500) return '';
    const n = b.cards.length;
    const c: Card = {
      id: crypto.randomUUID(), text: String(card.text ?? '').slice(0, 5000),
      url: /^(https?|file):/.test(card.url ?? '') ? card.url!.slice(0, 2000) : '', title: String(card.title ?? '').slice(0, 300),
      color: 0, x: 20 + (n % 4) * 270, y: 20 + Math.floor(n / 4) * 200, createdAt: Date.now(),
    };
    b.cards.push(c);
    this.changed();
    return c.id;
  }

  updateCard(boardId: string, cardId: string, patch: Partial<Card>): void {
    const c = this.board(boardId)?.cards.find(x => x.id === cardId);
    if (!c) return;
    if (typeof patch.text === 'string') c.text = patch.text.slice(0, 5000);
    if (patch.x !== undefined) c.x = clampPos(patch.x);
    if (patch.y !== undefined) c.y = clampPos(patch.y);
    if (patch.color !== undefined) c.color = Math.abs(Math.round(Number(patch.color) || 0)) % 5;
    this.changed();
  }

  removeCard(boardId: string, cardId: string): void {
    const b = this.board(boardId);
    if (b) b.cards = b.cards.filter(c => c.id !== cardId);
    this.changed();
  }

  flush(): void {
    this.store?.flush();
  }
}

export const boards = new Boards();
