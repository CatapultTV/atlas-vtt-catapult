import { App, TFile } from 'obsidian';
import { t } from '../i18n';
import { showNotice } from '../ui/notice';
import { ATLAS_VTT_DIR, remapAtlasStoragePath } from '../services/assetPaths';

export interface MigrationMapping {
    oldPath: string | RegExp;
    newPath: string | ((match: string) => string);
    description: string;
}

export class DataFileMigration {
    private readonly root = ATLAS_VTT_DIR;

    constructor(private readonly app: App) {}

    private absolutePath(path: string): string {
        return this.root + '/' + path;
    }

    private relativePath(path: string): string {
        const prefix = this.root + '/';
        return path.startsWith(prefix) ? path.slice(prefix.length) : '';
    }

    private migrations(): MigrationMapping[] {
        return [
            { oldPath: 'settings.json', newPath: '.atlas-data/settings.json', description: 'Settings file' },
            { oldPath: 'global-soundboard.json', newPath: '.atlas-data/global-soundboard.json', description: 'Global soundboard state' },
            { oldPath: 'collections/collections-metadata.json', newPath: '.atlas-data/collections-metadata.json', description: 'Collections metadata' },
            { oldPath: 'assets-metadata.json', newPath: '.atlas-data/assets-metadata.json', description: 'Assets metadata' },
            {
                oldPath: new RegExp('^collections/([^/]+)/playlists/(.+[.]json)$'),
                newPath: (path) => {
                    const parts = path.match(new RegExp('^collections/([^/]+)/playlists/(.+[.]json)$'));
                    return parts ? '.atlas-data/collections/' + parts[1] + '/playlists/' + parts[2] : path;
                },
                description: 'Collection playlists (folder)',
            },
            {
                oldPath: new RegExp('^collections/([^/]+)/playlists[.]json$'),
                newPath: (path) => {
                    const parts = path.match(new RegExp('^collections/([^/]+)/playlists[.]json$'));
                    return parts ? '.atlas-data/collections/' + parts[1] + '/playlists.json' : path;
                },
                description: 'Collection playlists (file)',
            },
            {
                oldPath: new RegExp('^collections/([^/]+)/ambient/(.+[.]json)$'),
                newPath: (path) => {
                    const parts = path.match(new RegExp('^collections/([^/]+)/ambient/(.+[.]json)$'));
                    return parts ? '.atlas-data/collections/' + parts[1] + '/ambient/' + parts[2] : path;
                },
                description: 'Collection ambient sounds',
            },
            {
                oldPath: new RegExp('^collections/([^/]+)/music/[.]metadata/(.+[.]json)$'),
                newPath: (path) => {
                    const parts = path.match(new RegExp('^collections/([^/]+)/music/[.]metadata/(.+[.]json)$'));
                    return parts ? '.atlas-data/collections/' + parts[1] + '/music/.metadata/' + parts[2] : path;
                },
                description: 'Music track metadata',
            },
            {
                oldPath: new RegExp('^collections/([^/]+)/maps/(.+[.]thumb[.]jpg)$'),
                newPath: (path) => {
                    const parts = path.match(new RegExp('^collections/([^/]+)/maps/(.+[.]thumb[.]jpg)$'));
                    return parts ? '.atlas-data/collections/' + parts[1] + '/maps/' + parts[2] : path;
                },
                description: 'Map thumbnails',
            },
        ];
    }

    async needsMigration(): Promise<boolean> {
        const migrationFlag = this.absolutePath('.atlas-data/migration-completed.json');
        if (await this.app.vault.adapter.exists(migrationFlag)) {
            const newSettingsPath = this.absolutePath('.atlas-data/settings.json');
            const oldSettingsPath = this.absolutePath('settings.json');
            const newExists = await this.app.vault.adapter.exists(newSettingsPath);
            const oldExists = await this.app.vault.adapter.exists(oldSettingsPath);
            if (oldExists && !newExists) {
                try {
                    await this.app.vault.adapter.remove(migrationFlag);
                } catch (error) {
                    console.error('[DataFileMigration] Failed to remove stale migration flag:', error);
                }
            } else {
                return false;
            }
        }

        const files = this.app.vault.getFiles();
        for (const migration of this.migrations()) {
            if (typeof migration.oldPath === 'string') {
                if (await this.app.vault.adapter.exists(this.absolutePath(migration.oldPath))) return true;
            } else if (files.some((file) => migration.oldPath instanceof RegExp && migration.oldPath.test(this.relativePath(file.path)))) {
                return true;
            }
        }
        return false;
    }

    async migrate(): Promise<void> {
        showNotice(t('migration.running'));
        let migratedCount = 0;
        let errorCount = 0;
        const allFiles = this.app.vault.getFiles();

        for (const migration of this.migrations()) {
            const filesToMigrate: TFile[] = [];
            if (typeof migration.oldPath === 'string') {
                const file = this.app.vault.getAbstractFileByPath(this.absolutePath(migration.oldPath));
                if (file instanceof TFile) filesToMigrate.push(file);
            } else {
                filesToMigrate.push(...allFiles.filter((file) => migration.oldPath instanceof RegExp && migration.oldPath.test(this.relativePath(file.path))));
            }

            for (const file of filesToMigrate) {
                try {
                    const relative = this.relativePath(file.path);
                    const newRelative = typeof migration.newPath === 'string' ? migration.newPath : migration.newPath(relative);
                    const newPath = this.absolutePath(newRelative);
                    await this.ensureDirectoryExists(newPath.substring(0, newPath.lastIndexOf('/')));
                    await this.app.fileManager.renameFile(file, newPath);
                    migratedCount++;
                } catch (error) {
                    console.error('[DataFileMigration] Failed to migrate ' + file.path + ':', error);
                    errorCount++;
                }
            }
        }

        try {
            const flagPath = this.absolutePath('.atlas-data/migration-completed.json');
            await this.ensureDirectoryExists(this.absolutePath('.atlas-data'));
            await this.app.vault.create(flagPath, JSON.stringify({
                version: 2,
                timestamp: new Date().toISOString(),
                migratedFiles: migratedCount,
                errors: errorCount,
            }, null, 2));
        } catch (error) {
            console.error('[DataFileMigration] Failed to create migration flag:', error);
        }

        if (errorCount > 0) showNotice(t('migration.errors', { count: errorCount }));
        else showNotice(t('migration.done', { count: migratedCount }));
    }

    private async ensureDirectoryExists(path: string): Promise<void> {
        const parts = path.split('/');
        let currentPath = '';
        for (const part of parts) {
            currentPath = currentPath ? currentPath + '/' + part : part;
            if (!await this.app.vault.adapter.exists(currentPath)) await this.app.vault.adapter.mkdir(currentPath);
        }
    }

    getNewPath(oldPath: string): string | null {
        const relative = this.relativePath(oldPath);
        for (const migration of this.migrations()) {
            if (typeof migration.oldPath === 'string') {
                if (relative === migration.oldPath) return this.absolutePath(typeof migration.newPath === 'string' ? migration.newPath : migration.newPath(relative));
            } else if (migration.oldPath.test(relative)) {
                const newRelative = typeof migration.newPath === 'string' ? migration.newPath : migration.newPath(relative);
                return this.absolutePath(newRelative);
            }
        }
        return null;
    }
}
/** Vault path of the thumbnail saved for a map, named after its .atlasmap file. */
export function mapThumbnailPath(mapPath: string): string {
    return getDataFilePath(mapPath.replace('.atlasmap', '.thumb.jpg'));
}

/**
 * Helper function to get the correct path for data files
 * This should be used throughout the codebase when saving/loading data files
 * We'll gradually move files to centralized location, starting with settings
 */
export function getDataFilePath(originalPath: string): string {
    originalPath = remapAtlasStoragePath(originalPath);
    const root = ATLAS_VTT_DIR;
    const prefix = `${root}/`;
    if (!originalPath.startsWith(prefix)) return originalPath;
    const relativePath = originalPath.slice(prefix.length);
    const data = `${root}/.atlas-data`;
    if (relativePath === 'settings.json') return `${data}/settings.json`;
    if (relativePath === 'global-soundboard.json') return `${data}/global-soundboard.json`;
    if (relativePath.endsWith('collections-metadata.json')) return `${data}/collections-metadata.json`;
    if (relativePath === 'assets-metadata.json') return `${data}/assets-metadata.json`;
    const mappings: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
        [new RegExp('^collections/([^/]+)/playlists/(.+[.]json)$'), (match) => `${data}/collections/${match[1]}/playlists/${match[2]}`],
        [new RegExp('^collections/([^/]+)/playlists[.]json$'), (match) => `${data}/collections/${match[1]}/playlists.json`],
        [new RegExp('^collections/([^/]+)/ambient/(.+[.]json)$'), (match) => `${data}/collections/${match[1]}/ambient/${match[2]}`],
        [new RegExp('^collections/([^/]+)/music/[.]metadata/(.+[.]json)$'), (match) => `${data}/collections/${match[1]}/music/.metadata/${match[2]}`],
        [new RegExp('^collections/([^/]+)/maps/(.+[.]thumb[.]jpg)$'), (match) => `${data}/collections/${match[1]}/maps/${match[2]}`],
    ];
    for (const [pattern, target] of mappings) {
        const match = relativePath.match(pattern);
        if (match) return target(match);
    }
    return originalPath;
}
