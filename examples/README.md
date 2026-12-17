# Examples

Run these independent examples from the repository root after
[setup](../README.md#setup-and-verification). All fixtures are synthetic.
`env -u REDACTION_SECRET` selects the public demonstration secret and prints
this expected warning to stderr:

```text
Warning: using the public demonstration secret; it provides no production confidentiality or authenticity.
```

The demo secret is public and provides no meaningful protection. Prefer
`--input` and `--key-file` for sensitive content: inline `--text` and `--key`
values may appear in process arguments and shell history. Keyword arguments
are also visible. See [encryption configuration](../README.md#encryption-configuration).

## Try it yourself
```sh
npm run --silent redact -- --text "I like beer and rootbeer." --keywords "beer"
npm run --silent unredact -- --text "I like XXXX and XXXX." --key "RECOVERY_KEY"
```

Replace `RECOVERY_KEY` with the key printed by redaction. The recovered text is
`I like beer and rootbeer.`. Inline text and keys may be visible in process
arguments and shell history; use file-based options for sensitive content.

A complete file roundtrip needs only two commands:

```sh
npm run --silent redact -- \
  --input document.txt --keywords "beer, 'Pepperoni Pizza'" \
  --output redacted.txt --key-output recovery-key.txt

npm run --silent unredact -- \
  --input redacted.txt --key-file recovery-key.txt --output recovered.txt
```

## Roundtrip

Redact the [original](roundtrip/original.txt) using the supplied
[keywords](roundtrip/keywords.txt), then recover using the generated files:

```sh
env -u REDACTION_SECRET npm run --silent redact -- \
  --input examples/roundtrip/original.txt \
  --keywords "$(cat examples/roundtrip/keywords.txt)" \
  --output examples/roundtrip/output/redacted.txt \
  --key-output examples/roundtrip/output/recovery-key.txt

env -u REDACTION_SECRET npm run --silent unredact -- \
  --input examples/roundtrip/output/redacted.txt \
  --key-file examples/roundtrip/output/recovery-key.txt \
  --output examples/roundtrip/output/recovered.txt
```

The first command displays:

```text
Redacted document:
Synthetic observatory log
Existing XXXX stays unchanged.
XXXX delta!
XXXX and XXXX; XXXX.
Unicode: XXXX, XXXX, 東京 🙂.
End of log.

Recovery key: <generated recovery key>
Status: REDACTED
```

The second command displays the exact original:

```text
Synthetic observatory log
Existing XXXX stays unchanged.
Alpha BETA gamma delta!
BEER and rootbeer; Pepperoni	Pizza.
Unicode: CAFÉ, caféine, 東京 🙂.
End of log.
```

The CLI creates `examples/roundtrip/output/` automatically. Inspect
`redacted.txt`, `recovery-key.txt`, and `recovered.txt` there. Repeating these
commands overwrites those output files. Recovery keys vary on each run; the
recovered file preserves all original bytes, including tabs and line breaks.

## Standalone redaction

Use the supplied [document](redact/original.txt) and [keywords](redact/keywords.txt):

```sh
env -u REDACTION_SECRET npm run --silent redact -- \
  --input examples/redact/original.txt \
  --keywords "$(cat examples/redact/keywords.txt)" \
  --output examples/redact/output/redacted.txt  \
  --key-output examples/redact/output/recovery-key.txt 
```
A new directory containing redacted text and recovery key will be generated 

Expected terminal output (the generated key varies):

```text
Redacted document:
Synthetic garden bulletin
XXXX, XXXX, and XXXX bloom.
“XXXX” meets XXXX.
XXXX; XXXX.
Unicode: XXXX, XXXX, 雪 🙂.
Existing XXXX remains.

Recovery key: <generated recovery key>
Status: REDACTED
```

Try unredacting generated file
```sh
env -u REDACTION_SECRET npm run --silent unredact -- \
  --input examples/redact/output/redacted.txt \
  --key-file examples/redact/output/recovery-key.txt
```

## Standalone recovery

Use the supplied [redacted document](unredact/redacted.txt) and
[recovery key](unredact/recovery-key.txt); no preceding redaction is needed:

```sh
env -u REDACTION_SECRET npm run --silent unredact -- \
  --input examples/unredact/redacted.txt \
  --key-file examples/unredact/recovery-key.txt
```

Expected terminal output:

```text
Synthetic archive note
Original marker XXXX stays.
Amber FOX creek.
Tea and teapot; Silver	Lake.
Unicode: jalapeño, 雪 🙂.
End of note.
```

The gaps between `Pepperoni` / `Pizza` and `Silver` / `Lake` above are literal
tabs. All supplied fixtures use valid UTF-8 and end with a newline. Preserve
these contents exactly; editing a redacted input invalidates its recovery key.
