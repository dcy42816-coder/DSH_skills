/**
 * Offline smoke test for the paste-as-file Client half.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'client.js'), 'utf8');

const React = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  useEffect: (effect) => { effect(); },
};

let captured = null;
globalThis.window = { __ModuleLoader__: { load: (entry) => { captured = entry; } } };

const listeners = [];
const styles = [];
const toasts = [];
globalThis.document = {
  head: { appendChild: (node) => { styles.push(node); } },
  body: {
    appendChild: (node) => { toasts.push(node); },
    removeChild() {},
  },
  createElement: () => ({
    textContent: '', className: '',
    remove() { this.removed = true; },
  }),
  addEventListener: (type, fn) => { listeners.push({ type, fn }); },
  removeEventListener: (type, fn) => {
    const index = listeners.findIndex((item) => item.type === type && item.fn === fn);
    if (index >= 0) listeners.splice(index, 1);
  },
};
globalThis.File = class {
  constructor(parts, name, options) {
    this.parts = parts; this.name = name; this.type = options?.type ?? '';
  }
};

new Function('window', 'document', 'File', source)(globalThis.window, globalThis.document, globalThis.File);

if (captured === null) throw new Error('bundle did not call __ModuleLoader__.load');

const dictionaries = {};
const registrations = [];
const created = [];
const added = [];
let acceptAttachments = true;
const ctx = {
  effect: (fn) => { const dispose = fn(); return () => { if (typeof dispose === 'function') dispose(); }; },
  get: (name) => (name === 'conversation'
    ? {
      createDrafts: (sessionId, files) => files.map((file) => {
        created.push({ sessionId, file });
        return { id: `draft-${created.length}` };
      }),
    }
    : undefined),
  locale: {
    register: (ns, dicts) => { dictionaries[ns] = dicts; return () => {}; },
    bind: (ns) => (key, params) => {
      const template = dictionaries[ns]?.zh?.[key] ?? key;
      return params ? template.replace(/\{(\w+)\}/g, (m, n) => (n in params ? String(params[n]) : m)) : template;
    },
  },
  slots: {
    inject: (name, cb) => { cb(); return () => {}; },
    register: (options, component) => { registrations.push({ options, component }); return () => {}; },
  },
};

const plugin = captured.factory((name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected require(${name})`);
});
plugin.apply(ctx);

if (registrations.length !== 1) throw new Error(`expected 1 registration, got ${registrations.length}`);
const { options, component } = registrations[0];
if (options.name !== 'conversation.composer.dock') throw new Error(`wrong slot ${options.name}`);
if (!styles[0].textContent.includes('.lcf-toast')) throw new Error('toast style missing');
if (!dictionaries.longCodeFile?.zh || !dictionaries.longCodeFile?.en) throw new Error('locale missing');

component({
  sessionId: 'sess-1',
  inputActions: { addAttachments: (ids) => { if (!acceptAttachments) return false; added.push(...ids); return true; } },
});
if (listeners.length !== 1) throw new Error(`expected one paste listener, got ${listeners.length}`);
const paste = listeners[0].fn;

const makeEvent = (text, files = []) => ({
  defaultPrevented: false,
  stopped: false,
  clipboardData: { files, getData: () => text },
  preventDefault() { this.defaultPrevented = true; },
  stopPropagation() { this.stopped = true; },
});

const big = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join('\n');
const bigEvent = makeEvent(big);
paste(bigEvent);
if (!bigEvent.defaultPrevented) throw new Error('big paste must be intercepted');
if (created.length !== 1) throw new Error(`expected one draft, got ${created.length}`);
if (created[0].file.name !== 'pasted.txt') throw new Error(`unexpected name ${created[0].file.name}`);
if (created[0].file.parts[0] !== big) throw new Error('draft must carry the pasted text');
if (added.length !== 1) throw new Error('attachment id must reach the composer');

// A fenced paste stores the code without its fence markers.
const fenced = makeEvent('```python\n' + 'x = 1\n'.repeat(200) + '```');
paste(fenced);
if (created[1].file.name !== 'pasted.py') throw new Error(`expected pasted.py, got ${created[1].file.name}`);
if (created[1].file.parts[0].includes('```')) throw new Error('fence markers must be stripped');

const small = makeEvent('hello world');
paste(small);
if (small.defaultPrevented) throw new Error('small paste must stay ordinary text');
if (created.length !== 2) throw new Error('small paste must not create a file');

const blank = makeEvent(' '.repeat(2000));
paste(blank);
if (blank.defaultPrevented) throw new Error('whitespace-only paste must stay ordinary text');

const withFile = makeEvent(big, [{ name: 'shot.png' }]);
paste(withFile);
if (withFile.defaultPrevented) throw new Error('a paste carrying files keeps the composer intake');

acceptAttachments = false;
const refused = makeEvent(big);
paste(refused);
if (refused.defaultPrevented) throw new Error('a refused attachment must leave the text paste alone');

console.log('SMOKE OK');
