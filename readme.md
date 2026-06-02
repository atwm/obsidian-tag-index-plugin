# Obsidian Tag Index Generator

An [Obsidian](https://obsidian.md) plugin that automatically generates and maintains index files for your tags — one file per tag, listing every note that carries it as an Obsidian wiki-link.

## Features

- Runs automatically on Obsidian startup (configurable)
- Triggered on demand via the command palette (*Update tag index*)
- Configurable output folder, excluded tags, excluded folders, and minimum file count
- Uses Obsidian's own metadata cache — no fragile YAML parsing
- Handles duplicate file names with path-qualified links to avoid ambiguity

## Example

For a tag `#freebsd` used in three notes, the plugin creates `tags/freebsd.md`:

```markdown
---
tags: [tag-index]
---

# freebsd

Files tagged with `#freebsd`:

- [[freebsd-porters-handbook]]
- [[freebsd-raspberry-pi-zero-2w-server]]
- [[add-a-mirror-to-an-existing-zfs-drive]]
```

## Installation

### Manual

1. Download `main.js` and `manifest.json` from the [latest release](../../releases/latest).
2. Create the folder `.obsidian/plugins/tag-index-generator/` in your vault.
3. Copy both files into that folder.
4. In Obsidian go to **Settings → Community plugins** and enable *Tag Index Generator*.

### From source

```bash
git clone https://github.com/<your-username>/obsidian-tag-index-generator.git
cd obsidian-tag-index-generator
npm install
npm run build
```

Then copy `main.js` and `manifest.json` into `.obsidian/plugins/tag-index-generator/`.

## Settings

| Setting | Default | Description |
|---|---|---|
| Update on startup | on | Regenerate index files each time Obsidian starts |
| Tags folder | `tags` | Vault folder where index files are created |
| Minimum file count | 2 | Only index tags used in this many files or more (1 = all tags) |
| Excluded tags | `clippings` | Comma-separated tags to skip |
| Excluded folders | `templates` | Comma-separated folders to skip when scanning |

The tags folder and `.obsidian` are always excluded from scanning.

## Development

```bash
npm install       # install dependencies
npm run dev       # build in watch mode (rebuilds on save)
npm run build     # production build
```

To release a new version:

1. Update `version` in `manifest.json` and `package.json`.
2. Add the new version to `versions.json`.
3. Commit and push a tag: `git tag 1.0.1 && git push origin 1.0.1`

GitHub Actions will build the plugin and create a draft release with the required assets attached.

## License

MIT
