import {
    App,
    Notice,
    Plugin,
    PluginSettingTab,
    Setting,
    TFile,
    normalizePath,
} from "obsidian";

interface TagIndexSettings {
    updateOnStartup: boolean;
    tagsFolder: string;
    excludedTags: string;
    excludedFolders: string;
    minFileCount: number;
}

const DEFAULT_SETTINGS: TagIndexSettings = {
    updateOnStartup: true,
    tagsFolder: "tags",
    excludedTags: "clippings",
    excludedFolders: "templates",
    minFileCount: 2,
};

export default class TagIndexPlugin extends Plugin {
    settings: TagIndexSettings;

    async onload() {
        await this.loadSettings();

        this.addCommand({
            id: "update-tag-index",
            name: "Update tag index",
            callback: async () => {
                const count = await this.updateTagIndex();
                new Notice(`Tag index updated: ${count} file(s) written.`);
            },
        });

        this.addSettingTab(new TagIndexSettingTab(this.app, this));

        if (this.settings.updateOnStartup) {
            this.app.workspace.onLayoutReady(() => {
                this.updateTagIndex();
            });
        }
    }

    onunload() {}

    private getExcludedTags(): Set<string> {
        return new Set(
            this.settings.excludedTags
                .split(",")
                .map((t) => t.trim().toLowerCase())
                .filter(Boolean)
        );
    }

    private getExcludedFolders(): string[] {
        const folders = this.settings.excludedFolders
            .split(",")
            .map((f) => f.trim())
            .filter(Boolean);
        // Always exclude the tags folder and .obsidian
        folders.push(this.settings.tagsFolder, ".obsidian");
        return [...new Set(folders)];
    }

    private isExcluded(file: TFile): boolean {
        for (const folder of this.getExcludedFolders()) {
            const prefix = folder.endsWith("/") ? folder : folder + "/";
            if (file.path.startsWith(prefix)) return true;
        }
        return false;
    }

    async updateTagIndex(): Promise<number> {
        const tagMap = new Map<string, TFile[]>();
        const excludedTags = this.getExcludedTags();

        for (const file of this.app.vault.getMarkdownFiles()) {
            if (this.isExcluded(file)) continue;

            const cache = this.app.metadataCache.getFileCache(file);
            if (!cache?.frontmatter) continue;

            let rawTags = cache.frontmatter.tags;
            if (!rawTags) continue;

            // Obsidian normalises tags to an array, but guard against plain strings
            if (typeof rawTags === "string") rawTags = [rawTags];
            if (!Array.isArray(rawTags)) continue;

            for (const tag of rawTags) {
                if (typeof tag !== "string") continue;
                const normalised = tag.toLowerCase();
                if (excludedTags.has(normalised)) continue;
                if (!tagMap.has(normalised)) tagMap.set(normalised, []);
                tagMap.get(normalised)!.push(file);
            }
        }

        // Ensure the tags folder exists
        const tagsFolderPath = normalizePath(this.settings.tagsFolder);
        if (!this.app.vault.getAbstractFileByPath(tagsFolderPath)) {
            await this.app.vault.createFolder(tagsFolderPath);
        }

        // Detect files that share a base name (need path-qualified links)
        const nameCounts = new Map<string, number>();
        for (const f of this.app.vault.getMarkdownFiles()) {
            nameCounts.set(f.name, (nameCounts.get(f.name) ?? 0) + 1);
        }

        let written = 0;

        for (const [tag, files] of [...tagMap.entries()].sort(([a], [b]) => a.localeCompare(b))) {
            if (files.length < this.settings.minFileCount) continue;

            const safeFileName = tag
                .replace(/\//g, "-")
                .replace(/[^\w-]/g, "-");
            const tagFilePath = normalizePath(
                `${this.settings.tagsFolder}/${safeFileName}.md`
            );

            const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));

            const links = sorted
                .map((f) => {
                    const baseName = f.basename;
                    if ((nameCounts.get(f.name) ?? 0) > 1) {
                        const pathNoExt = f.path.replace(/\.md$/, "");
                        return `- [[${pathNoExt}|${baseName}]]`;
                    }
                    return `- [[${baseName}]]`;
                })
                .join("\n");

            const content =
                `---\ntags: [tag-index]\n---\n\n` +
                `# ${tag}\n\n` +
                `Files tagged with \`#${tag}\`:\n\n` +
                `${links}\n`;

            const existingFile = this.app.vault.getAbstractFileByPath(tagFilePath);
            if (existingFile instanceof TFile) {
                const current = await this.app.vault.read(existingFile);
                if (current.trimEnd() !== content.trimEnd()) {
                    await this.app.vault.modify(existingFile, content);
                    written++;
                }
            } else {
                await this.app.vault.create(tagFilePath, content);
                written++;
            }
        }

        return written;
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}

class TagIndexSettingTab extends PluginSettingTab {
    plugin: TagIndexPlugin;

    constructor(app: App, plugin: TagIndexPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.createEl("h2", { text: "Tag Index Generator" });

        new Setting(containerEl)
            .setName("Update on startup")
            .setDesc(
                "Automatically regenerate tag index files each time Obsidian starts."
            )
            .addToggle((toggle) =>
                toggle
                    .setValue(this.plugin.settings.updateOnStartup)
                    .onChange(async (value) => {
                        this.plugin.settings.updateOnStartup = value;
                        await this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Tags folder")
            .setDesc("Vault folder where tag index files are created.")
            .addText((text) =>
                text
                    .setPlaceholder("tags")
                    .setValue(this.plugin.settings.tagsFolder)
                    .onChange(async (value) => {
                        this.plugin.settings.tagsFolder = value.trim() || "tags";
                        await this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Minimum file count")
            .setDesc(
                "Only create an index for tags that appear in at least this many files (1 = all tags)."
            )
            .addSlider((slider) =>
                slider
                    .setLimits(1, 20, 1)
                    .setValue(this.plugin.settings.minFileCount)
                    .setDynamicTooltip()
                    .onChange(async (value) => {
                        this.plugin.settings.minFileCount = value;
                        await this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Excluded tags")
            .setDesc("Comma-separated tags to exclude from the index.")
            .addText((text) =>
                text
                    .setPlaceholder("clippings, inbox")
                    .setValue(this.plugin.settings.excludedTags)
                    .onChange(async (value) => {
                        this.plugin.settings.excludedTags = value;
                        await this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Excluded folders")
            .setDesc(
                "Comma-separated vault folders to skip when scanning for tags. The tags folder and .obsidian are always excluded."
            )
            .addText((text) =>
                text
                    .setPlaceholder("templates, archive")
                    .setValue(this.plugin.settings.excludedFolders)
                    .onChange(async (value) => {
                        this.plugin.settings.excludedFolders = value;
                        await this.plugin.saveSettings();
                    })
            );

        new Setting(containerEl)
            .setName("Update now")
            .setDesc("Manually trigger a full tag index regeneration.")
            .addButton((button) =>
                button
                    .setButtonText("Update tag index")
                    .setCta()
                    .onClick(async () => {
                        button.setButtonText("Updating…");
                        button.setDisabled(true);
                        const count = await this.plugin.updateTagIndex();
                        new Notice(`Tag index updated: ${count} file(s) written.`);
                        button.setButtonText("Update tag index");
                        button.setDisabled(false);
                    })
            );
    }
}
