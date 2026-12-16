# Original assesment

## Assignment Part 1
**Build a program that can be demoed to process classified documents (text format) and remove censored text.**

Definition:
The program will remove given keywords and phrases from document text and insert XXXX at the locations where the text was removed.
Input parameters:
1. String of keywords and phrases – a string of censored keywords and phrases separated by spaces or commas. Phrases will be enclosed in single or double-quotes. Some examples:
```text
Hello world “Boston Red Sox”, ‘Pepperoni Pizza’, ‘Cheese Pizza’, beer
```

3. Document text – the original document text that needs the provided keywords and phrases removed (masked out).

Returns:
Document text with indicated keywords and phrases removed and replaced with `XXXX`.

## Assignment Part 2
**Extend your solution to part 1 to support unredacting a document using a key.**

Definition:
The program will accept a key that can be used to unredact a document text.

Input parameters:
- A key – a string (does not need to be truly cryptographic) that can be used to unredact the text in the second parameter.
- Document text – Redacted document text to be unredacted using the given key.

Returns:
Document text with unredacted content.


## Assignment Part 3
As an extension to parts one and two, you’ve been asked to store the documents and make them searchable by the keywords that were redacted from them.  Be prepared to discuss how you’d design this system.  How would you store the data?  How would you make it searchable?  How would you expose it to external consumers? Don’t worry about implementing anything for this section.

---

### RQ-01 — Keyword Matching con las siguientes reglas:
- Case-insensitive matching.
- Censurar la palabra completa cuando contenga el keyword.
- Considerar palabra una secuencia de caracteres alfanuméricos.
- Preservar puntuación y delimitadores.
- Distinguir internamente entre EXACT y CONTAINS.

RQ-02 — Phrase Matching con las siguientes reglas:
- Case-insensitive matching.
- Buscar la frase completa por contención.
- Censurar completamente las palabras afectadas por la coincidencia.
- Permitir uno o más caracteres de whitespace entre las palabras de la frase.
- Preservar puntuación y delimitadores externos a la coincidencia.
- Distinguir internamente entre EXACT y CONTAINS.

RQ-03 — Overlapping Matches con las siguientes reglas:
- Identificar coincidencias sobre el documento original.
- Unificar coincidencias superpuestas en una sola redacción.
- Reemplazar cada región unificada con el literal XXXX.
- Mantener separadas las coincidencias que no se superponen.
- Conservar internamente todos los keywords y tipos de coincidencia asociados a cada redacción.
- Garantizar que el resultado no dependa del orden de los keywords proporcionados.

RQ-04 — Keyword Input Parsing
- Accept individual keywords separated by spaces or commas.
- Accept phrases enclosed in single or double quotes,
  including straight and typographic quotation marks.
- Ignore redundant whitespace and separators outside phrases.
- Ignore empty keywords and phrases.
- Identify duplicate keywords and phrases independently
  of letter casing.
- Process each unique keyword or phrase only once.
- Reject malformed input containing unclosed quotation
  marks and provide a descriptive error.

RQ-05 — Empty Input and No Matches
- Accept empty documents.
- Accept empty keyword lists.
- Return the original document unchanged when no matches
  are found.
- Indicate when no redaction has been performed.
- Distinguish between empty documents, empty keyword lists,
  and documents containing no matches.
- Treat these scenarios as valid results rather than errors.

RQ-06 — Redaction Output and Existing Masks
- Replace each redaction region with the literal string XXXX.
- Do not append or prepend identifiers to the redaction marker.
- Preserve all content outside redaction regions.
- Do not automatically interpret existing occurrences of XXXX
  as redacted content.
- Allow existing occurrences of XXXX to be redacted when
  matched by a provided keyword or phrase.
- Retain the information required to distinguish generated
  redaction markers from original document content during
  unredaction.


RQ-07 — Recovery Key
- Generate a recovery key for every successful redaction
  operation, including operations with no matches.
- Represent the recovery key as a string.
- Contain the information required to reconstruct the
  original document exactly.
- Protect sensitive recovery metadata through authenticated
  encryption.
- Allow unredaction using the redacted document and its
  corresponding recovery key.
- Do not require document persistence, sessions, or
  per-document server-side state.
- Support recovery across program executions using the
  same encryption secret.
- Treat recovery keys as sensitive information.
- Support a reproducible demonstration secret for the PoC.


RQ-08 — Document and Recovery Key Integrity
- Bind each recovery key to the exact content of its
  corresponding redacted document.
- Validate recovery key authenticity and integrity before
  using its contents.
- Validate redacted document integrity before unredaction.
- Reject modified documents, including changes to whitespace,
  punctuation, and line breaks.
- Reject invalid, corrupted, or incompatible recovery keys.
- Prevent partial recovery when any validation fails.
- Return descriptive errors without exposing sensitive data.
- Guarantee exact reconstruction of the original document
  upon successful unredaction.


RQ-09 — Sequential Redaction
- Allow redaction of previously redacted documents.
- Treat each redaction operation as independent.
- Generate an independent recovery key for each operation.
- Restore the exact document received as input for the
  corresponding redaction operation.
- Support reconstruction of the original document by
  applying recovery keys in reverse operation order.


RQ-10 — Document Processing Scope
- Process documents as plain text strings.
- Support Unicode characters.
- Preserve whitespace, tabs, and line breaks.
- Process the entire document in memory.
- Do not impose an arbitrary document size limit.
- Limit processing capacity to the available runtime
  resources.
- Exclude streaming and distributed processing from
  the PoC scope.


RQ-11 — Program Interface
- Provide a command-line interface (CLI).
- Expose two independent operations: redact and unredact.
- Accept a document and a keyword string as redaction input.
- Return the redacted document, recovery key, and
  operation status.
- Accept a redacted document and its recovery key as
  unredaction input.
- Return the recovered document or a descriptive error.
- Allow both operations to be demonstrated without
  modifying the source code.
- Do not require external services to run the program.
