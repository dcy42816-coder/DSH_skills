/**
 * paste-as-file — Client half.
 *
 * Pasting a large block of text into the composer turns it into a real file
 * attachment, the way the DeepSeek web page does: the input box keeps a file
 * card instead of a wall of text, and the file rides the message when sent.
 *
 * The file is a normal DSH attachment, so it lives in the host attachment store
 * for as long as a session references it. `tools/purge-attachments.mjs` reclaims
 * the ones nothing references any more.
 */
window.__ModuleLoader__.load({
  id: '@local/long-code-file',
  factory(require) {
    const React = require('react');
    const NS = 'longCodeFile';

    const MIN_CHARS = 800;
    const MIN_LINES = 12;

    const CSS = `
.lcf-toast {
  position: fixed;
  left: 50%;
  bottom: 104px;
  transform: translateX(-50%);
  z-index: 40;
  padding: 6px 12px;
  border-radius: 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 12%);
  pointer-events: none;
}
`;

    // Materialization-time side effect: the module system claims this tag for the
    // package and removes it when the module unloads.
    if (typeof document !== 'undefined' && document.head) {
      const style = document.createElement('style');
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const ZH = { filed: '已存成文件：{name}', failed: '存成文件失败，已按普通文本粘贴' };
    const EN = { filed: 'Saved as a file: {name}', failed: 'Could not create the file; pasted as plain text' };

    const EXT = {
      python: 'py', py: 'py', javascript: 'js', js: 'js', jsx: 'jsx', typescript: 'ts', ts: 'ts', tsx: 'tsx',
      json: 'json', yaml: 'yml', yml: 'yml', toml: 'toml', xml: 'xml', html: 'html', css: 'css',
      java: 'java', c: 'c', h: 'h', cpp: 'cpp', 'c++': 'cpp', cs: 'cs', go: 'go', rust: 'rs', rs: 'rs',
      rb: 'rb', ruby: 'rb', php: 'php', swift: 'swift', kt: 'kt', kotlin: 'kt', sql: 'sql',
      sh: 'sh', bash: 'sh', zsh: 'sh', ps1: 'ps1', powershell: 'ps1', bat: 'bat', lua: 'lua',
      dart: 'dart', scala: 'scala', vue: 'vue', svelte: 'svelte', md: 'md', markdown: 'md',
      ini: 'ini', conf: 'conf', log: 'log', csv: 'csv', txt: 'txt', text: 'txt', plaintext: 'txt',
    };

    /** Whether this paste is large enough to become a file. */
    function isBigPaste(text) {
      if (text.trim() === '') return false;
      if (text.length >= MIN_CHARS) return true;
      return text.split('\n').length >= MIN_LINES && text.length >= 200;
    }

    /**
     * Name the file after the fence language, stripping the fence markers so the
     * stored file holds code rather than a fenced wrapper.
     * @param text - pasted text.
     * @returns the display name and the text to store.
     */
    function fileOf(text) {
      const fenced = text.match(/^\s*(?:```|~~~)([A-Za-z0-9_+#.-]*)[^\n]*\n([\s\S]*?)\n?\s*(?:```|~~~)\s*$/)
      if (fenced !== null) {
        const ext = EXT[(fenced[1] || '').toLowerCase()]
        return { name: 'pasted.' + (ext ?? 'txt'), body: fenced[2] }
      }
      return { name: 'pasted.txt', body: text }
    }

    /** Composer state published for the paste handler. */
    let composer = null;

    /**
     * Register a document-level paste handler that turns an oversized plain-text
     * paste into a draft file attachment before the composer consumes it.
     * @param ctx - Client plugin context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'paste-as-file: dictionaries');
      const t = ctx.locale.bind(NS);

      let toast = null;
      const flash = (message) => {
        try {
          if (toast !== null) toast.remove();
          const node = document.createElement('div');
          node.className = 'lcf-toast';
          node.textContent = message;
          document.body.appendChild(node);
          toast = node;
          setTimeout(() => {
            node.remove();
            if (toast === node) toast = null;
          }, 1800);
        } catch (error) {
          // The notice is cosmetic; never break the paste path over it.
        }
      };

      ctx.effect(() => {
        const onPaste = (event) => {
          if (composer === null) return;
          if (event.defaultPrevented) return;
          const data = event.clipboardData;
          if (data === null || data === undefined) return;
          // Pasted files keep the composer's own intake path.
          if (data.files !== undefined && data.files.length > 0) return;
          const text = data.getData('text/plain');
          if (text === '' || !isBigPaste(text)) return;

          const { sessionId, inputActions } = composer;
          const { name, body } = fileOf(text);

          let converted = false;
          try {
            const conversation = ctx.get('conversation');
            if (conversation === undefined) throw new Error('conversation service unavailable');
            const file = new File([body], name, { type: 'text/plain' });
            const drafts = conversation.createDrafts(sessionId, [file], true);
            converted = inputActions.addAttachments(drafts.map((draft) => draft.id));
          } catch (error) {
            converted = false;
          }

          // Only take the paste once the attachment is really in place; a failed
          // conversion must leave the ordinary text paste alone.
          if (!converted) {
            flash(t('failed'));
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          flash(t('filed', { name: name }));
        };
        document.addEventListener('paste', onPaste, true);
        return () => { document.removeEventListener('paste', onPaste, true); };
      }, 'paste-as-file: paste intake');

      ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock',
        id: 'paste-as-file',
        order: 90,
      }, function PasteAsFileEntry(props) {
        const { sessionId, inputActions } = props;
        React.useEffect(() => {
          composer = { sessionId, inputActions };
          return () => { composer = null; };
        }, [sessionId, inputActions]);
        return null;
      }));
    }

    return { inject: ['slots', 'locale'], apply: apply };
  },
});
