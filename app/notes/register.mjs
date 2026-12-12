import { documentById, sectionById } from '../plan/catalog.mjs';

const PREFIX = 'embedded-preview-load:';

export class NoteRegister {
  #storage;

  constructor(storage) {
    this.#storage = storage;
  }

  read(board) {
    try {
      const raw = JSON.parse(this.#storage.getItem(PREFIX + board) || '[]');
      return Array.isArray(raw) ? raw.filter(note => note?.id && note?.text && note?.source) : [];
    } catch {
      return [];
    }
  }

  add(board, { source, other, text, sourcePosition }) {
    const message = text.trim().slice(0, 450);
    if (!message || !documentById(source)) return null;
    const current = this.read(board);
    const section = sectionById(sourcePosition?.section)?.id || 'opening';
    const note = {
      id: globalThis.crypto.randomUUID(),
      source,
      target: other || null,
      sourceSection: section,
      targetSection: other ? section : null,
      text: message,
      savedAt: new Date().toISOString()
    };
    this.#save(board, [note, ...current].slice(0, 30));
    return note;
  }

  remove(board, id) {
    this.#save(board, this.read(board).filter(note => note.id !== id));
  }

  #save(board, notes) {
    this.#storage.setItem(PREFIX + board, JSON.stringify(notes));
  }
}

export function noteLocation(note) {
  const source = documentById(note.source)?.short ?? note.source;
  const target = documentById(note.target)?.short;
  const start = source + ' · ' + (sectionById(note.sourceSection)?.label ?? '开页文字');
  return target ? start + ' / ' + target + ' · ' + (sectionById(note.targetSection)?.label ?? '开页文字') : start;
}
