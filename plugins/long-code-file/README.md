# Paste as file card

Pasting a large block of text into the composer turns it into a real file
attachment, so the input box keeps a compact file chip instead of a wall of
text. This matches the DeepSeek web page, and the file rides the message.

## What it does

- A plain-text paste of 800+ characters, or 12+ lines and at least 200
  characters, becomes one draft file attachment.
- A fenced paste stores the code without its fence markers: ```` ```python ````
  becomes `pasted.py`. Anything else becomes `pasted.txt`.
- Files, images, short pastes, and whitespace-only pastes keep the composer's
  own handling. If the attachment cannot be created, the paste falls back to
  ordinary text so nothing is lost.

## Where the bytes live

The file is a normal DSH attachment under `DSH_HOME/attachments/v1`. It stays
there once sent, because the session log references it by content id.

Deleting a conversation does **not** delete its attachments: the store is
append-only and has no retention pass. Use the bundled tool to reclaim them.

## Reclaiming space

Both tools are read-only by default. They decode every session log (a log is a
concatenation of many zstd frames, so a plain decompress would only see the
first) and collect the attachment ids still referenced.

```
node tools/scan-attachments.mjs            # what a purge would free
node tools/purge-attachments.mjs           # the same plan, still a dry run
node tools/purge-attachments.mjs --apply   # delete the unreferenced objects
```

`purge-attachments.mjs` refuses to run when any session log cannot be read, and
only touches names shaped exactly like a sha256 attachment id.

## Limits

- Only plain-text pastes are affected; typing and drag-and-drop are untouched.
- The threshold is fixed; there is no settings row yet.
- The cleanup tools are commands, not a button in the UI.
