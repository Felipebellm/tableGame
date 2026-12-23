# Rule system content

The text and data of the predefined rule systems, one folder per system, named after its slug
(`fantasia-5e/`). The database is filled from these files with:

```
php artisan system:import fantasia-5e
```

Fantasia 5E is generated from the 5e-bits data by `scripts/content/convert-5e-bits.mjs` (see
`fantasia-5e/SOURCE.md` for the version and licences): edit its Portuguese here, but change its
entries and English by re-running the converter.

Translation happens here, in the files, once. The app never translates anything while it runs:
it stores every language and answers in the one the reader picked, falling back to the original.

## Layout

```
fantasia-5e/
  entries/          what is the same in every language
    conditions.json
    spells.json
  text/
    en/             the original (the system's source language)
      conditions.json
      spells.json
    pt_BR/          the translation; may cover only part of the entries
      conditions.json
```

Split files however reads best (by kind, by chapter). Only the folders matter: every file in
`entries/` is read, and every file in `text/<locale>/`. Languages are `en` and `pt_BR`.

## Entries

`entries/*.json` is a list. Nothing in an entry is translated.

```json
[
  { "key": "spell.fireball", "kind": "spell", "sort": 0,
    "data": { "level": 3, "school": "evocation", "damage": "8d6", "range_ft": 150 } },
  { "key": "class.fighter", "kind": "class", "data": { "hit_die": "d10" } },
  { "key": "class.fighter.second-wind", "kind": "class-feature", "parent": "class.fighter",
    "sort": 1, "data": { "level": 1 } }
]
```

- `key` (required): stable id, lowercase letters, digits, `.`, `-` and `_`. Never rename one
  that has shipped: characters and links will point at it.
- `kind` (required): free word such as `class`, `spell`, `condition`, `rule`.
- `parent`: key of the entry it belongs under (a feature under its class).
- `sort`: order among siblings, 0 or more. Entries with the same `sort` are listed by name in
  the reader's language.
- `data`: mechanics as numbers and codes. No sentences here: words go in `text/`.

## Text

`text/<locale>/*.json` is an object keyed by entry key.

```json
{
  "spell.fireball": {
    "name": "Bola de Fogo",
    "summary": "Uma explosão de chamas atinge todos numa esfera de 6 metros.",
    "body": "Markdown with the full text.",
    "fields": { "casting_time": "Ação", "range": "45 metros" },
    "status": "draft"
  }
}
```

- `name` (required), `summary` (one line for lists), `body` (Markdown).
- `fields`: every other translatable string, keyed by where it sits in `data`, such as
  `"range"` or `"proficiency_choices.0.desc"`. Short codes (a size, a casting time) are also kept
  in `data` in the original language; longer text lives only here. Use the same field names in
  every language.
- `status`, translations only: `draft` (translated, not reviewed yet; the default) or
  `reviewed`. The original language has no status.

Every entry needs text in the original language. A translation can be partial: entries
without one are shown in the original until it exists.

## Keeping translations current

When an original text changes, its translation is marked stale until the translation is
edited too. See where each language stands with:

```
php artisan system:translations fantasia-5e
```

## Portuguese terms

Use the terms Brazilian players know (Classe de Armadura, Pontos de Vida, Teste de Resistência,
Vantagem, Desvantagem), but translate from the SRD's English text: don't copy wording from the
published Brazilian books, which are copyrighted. The SRD is CC-BY-4.0, so translations of it are
allowed with the attribution the system already carries.
