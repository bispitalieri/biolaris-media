# Frontend translations

Translations are organized by language and namespace. Each language has a folder
named with its language code, containing `common.json` and one JSON file per page or
feature:

```text
locales/
  en/
    common.json
    combine-pdfs.json
    remove-background.json
  fr/
    common.json
    combine-pdfs.json
    remove-background.json
```

Use `common.json` for the language name and strings shared across the app. Put
page- or feature-specific strings in their matching namespace file. Namespace file
names must use `kebab-case`, and keys should not repeat the namespace name.

For example, `fr/common.json`:

```json
{
  "languageName": "Français",
  "save": "Enregistrer"
}
```

And `fr/combine-pdfs.json`:

```json
{
  "description": "Fusionnez des PDF localement."
}
```

When adding a language, create its folder and provide the same namespaces, keys, and
interpolation placeholders as in `en/`. `languageName` is displayed in the language
selector. Vite discovers locale JSON files automatically; the existing namespaces
do not need per-language registration. If you add a new namespace, also update the
TypeScript namespace declarations in `src/lib/i18n.ts`.

To localize backend-generated menus and messages in that language as well, add the
corresponding catalog under `src-tauri/locales/` and include the language in
`available-locales` in `src-tauri/Cargo.toml`.
