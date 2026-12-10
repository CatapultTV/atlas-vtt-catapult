import { App, TFile } from 'obsidian';
import { t } from '../i18n';
import { showNotice } from '../ui/notice';
import { ATLAS_VTT_DIR } from '../services/assetPaths';

export interface MigrationMapping {
    oldPath: string | RegExp;
    newPath: string | ((match: string) => string);
    description: string;
}

export class DataFileMigration {
    private app: App;
    
    private get migrations(): MigrationMapping[] {
        const root = ATLAS_VTT_DIR;
        const escapedRoot = root.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
        const collectionPrefix = '^' + escapedRoot + '/collections/';
        const hiddenPrefix = root + '/.atlas-data/';
        return [
            { oldPath: root + '/settings.json', newPath: hiddenPrefix + 'settings.json', description: 'Settings file' },
            { oldPath: root + '/global-soundboard.json', newPath: hiddenPrefix + 'global-soundboard.json', description: 'Global soundboard state' },
            { oldPath: root + '/collections/collections-metadata.json', newPath: hiddenPrefix + 'collections-metadata.json', description: 'Collections metadata' },
            { oldPath: root + '/assets-metadata.json', newPath: hiddenPrefix + 'assets-metadata.json', description: 'Assets metadata' },
            {
                oldPath: new RegExp(collectionPrefix + '([^/]+)/playlists/(.+\\.json)$'),
                newPath: (match: string) => match.replace(new RegExp(collectionPrefix), hiddenPrefix + 'collections/'),
                description: 'Collection playlists (folder)'
            },
            {
                oldPath: new RegExp(collectionPrefix + '([^/]+)/playlists\\.json$'),
                newPath: (match: string) => match.replace(new RegExp(collectionPrefix), hiddenPrefix + 'collections/'),
                description: 'Collection playlists (file)'
            },
            {
                oldPath: new RegExp(collectionPrefix + '([^/]+)/ambient/(.+\\.json)$'),
                newPath: (match: string) => match.replace(new RegExp(collectionPrefix), hiddenPrefix + 'collections/'),
                description: 'Collection ambient sounds'
            },
            {
                oldPath: new RegExp(collectionPrefix + '([^/]+)/music/\\.metadata/(.+\\.json)$'),
                newPath: (match: string) => match.replace(new RegExp(collectionPrefix), hiddenPrefix + 'collections/'),
                description: 'Music track metadata'
            },
            {
                oldPath: new RegExp(collectionPrefix + '([^/]+)/maps/(.+\\.thumb\\.jpg)$'),
                newPath: (match: string) => match.replace(new RegExp(collectionPrefix), hiddenPrefix + 'collections/'),
                description: 'Map thumbnails'
            }
        ];
    }

    constructor(app: App) {
        this.app = app;
    }

    async needsMigration(): Promise<boolean> {
        // Check if the migration has already been completed
        const migrationFlag = `${ATLAS_VTT_DIR}/.atlas-data/migration-completed.json`;
        if (await this.app.vault.adapter.exists(migrationFlag)) {
            // Double-check that the migration actually completed by checking if files exist at new locations
            const newSettingsPath = `${ATLAS_VTT_DIR}/.atlas-data/settings.json`;
            const oldSettingsPath = `${ATLAS_VTT_DIR}/settings.json`;
            
            const newExists = await this.app.vault.adapter.exists(newSettingsPath);
            const oldExists = await this.app.vault.adapter.exists(oldSettingsPath);
            
            // If old files exist but new ones don't, the migration didn't actually complete
            if (oldExists && !newExists) {
                try {
                    await this.app.vault.adapter.remove(migrationFlag);
                } catch (e) {
                    console.error('[DataFileMigration] Failed to remove stale migration flag:', e);
                }
                // Continue to check for migration
            } else {
                return false;
            }
        }

        // Check if any old files exist
        for (const migration of this.migrations) {
            if (typeof migration.oldPath === 'string') {
                const exists = await this.app.vault.adapter.exists(migration.oldPath);
                if (exists) {
                    return true;
                }
            } else {
                // For regex patterns, check common locations
                const allFiles = this.app.vault.getFiles();
                const oldPathPattern = migration.oldPath;
                const matchingFiles = allFiles.filter(file => oldPathPattern.test(file.path));
                if (matchingFiles.length > 0) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Run the migration
     */
    async migrate(): Promise<void> {
        showNotice(t('migration.running'));

        let migratedCount = 0;
        let errorCount = 0;

        // Get all files in the vault
        const allFiles = this.app.vault.getFiles();

        for (const migration of this.migrations) {
            const filesToMigrate: TFile[] = [];

            if (typeof migration.oldPath === 'string') {
                // Exact path match
                const file = this.app.vault.getAbstractFileByPath(migration.oldPath);
                if (file instanceof TFile) {
                    filesToMigrate.push(file);
                }
            } else {
                // Regex pattern match
                const oldPathPattern = migration.oldPath;
                filesToMigrate.push(...allFiles.filter(file => oldPathPattern.test(file.path)));
            }

            for (const file of filesToMigrate) {
                try {
                    const newPath = typeof migration.newPath === 'string' 
                        ? migration.newPath 
                        : migration.newPath(file.path);

                    // Ensure target directory exists
                    const targetDir = newPath.substring(0, newPath.lastIndexOf('/'));
                    await this.ensureDirectoryExists(targetDir);

                    // Move the file
                    await this.app.fileManager.renameFile(file, newPath);
                    migratedCount++;
                } catch (error) {
                    console.error(`Failed to migrate ${file.path}:`, error);
                    errorCount++;
                }
            }
        }

        // Create migration flag
        try {
            await this.ensureDirectoryExists(`${ATLAS_VTT_DIR}/.atlas-data`);
            await this.app.vault.create(
                `${ATLAS_VTT_DIR}/.atlas-data/migration-completed.json`,
                JSON.stringify({
                    version: 2,
                    timestamp: new Date().toISOString(),
                    migratedFiles: migratedCount,
                    errors: errorCount
                }, null, 2)
            );
        } catch (error) {
            console.error('Failed to create migration flag:', error);
        }

        if (errorCount > 0) {
            showNotice(t('migration.errors', { count: errorCount }));
        } else {
            showNotice(t('migration.done', { count: migratedCount }));
        }
    }

    /**
     * Ensure a directory exists, creating it if necessary
     */
    private async ensureDirectoryExists(path: string): Promise<void> {
        const parts = path.split('/');
        let currentPath = '';

        for (const part of parts) {
            currentPath = currentPath ? `${currentPath}/${part}` : part;
            
            if (!await this.app.vault.adapter.exists(currentPath)) {
                await this.app.vault.adapter.mkdir(currentPath);
            }
        }
    }

    /**
     * Get the new path for a given old path
     */
    getNewPath(oldPath: string): string | null {
        for (const migration of this.migrations) {
            if (typeof migration.oldPath === 'string') {
                if (oldPath === migration.oldPath) {
                    return typeof migration.newPath === 'string' 
                        ? migration.newPath 
                        : migration.newPath(oldPath);
                }
            } else {
                if (migration.oldPath.test(oldPath)) {
                    return typeof migration.newPath === 'string' 
                        ? migration.newPath 
                        : migration.newPath(oldPath);
                }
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
    const root = ATLAS_VTT_DIR;
    const escapedRoot = root.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
    const hiddenPrefix = root + '/.atlas-data/';
    if (originalPath === root + '/settings.json') return hiddenPrefix + 'settings.json';
    if (originalPath === root + '/global-soundboard.json') return hiddenPrefix + 'global-soundboard.json';
    if (originalPath.endsWith('collections-metadata.json')) return hiddenPrefix + 'collections-metadata.json';
    if (originalPath === root + '/assets-metadata.json') return hiddenPrefix + 'assets-metadata.json';

    const patterns: Array<[RegExp, string]> = [
        [new RegExp('^' + escapedRoot + '/collections/([^/]+)/playlists/(.+\\.json)$'), hiddenPrefix + 'collections/$1/playlists/$2'],
        [new RegExp('^' + escapedRoot + '/collections/([^/]+)/playlists\\.json$'), hiddenPrefix + 'collections/$1/playlists.json'],
        [new RegExp('^' + escapedRoot + '/collections/([^/]+)/ambient/(.+\\.json)$'), hiddenPrefix + 'collections/$1/ambient/$2'],
        [new RegExp('^' + escapedRoot + '/collections/([^/]+)/music/\\.metadata/(.+\\.json)$'), hiddenPrefix + 'collections/$1/music/.metadata/$2'],
        [new RegExp('^' + escapedRoot + '/collections/([^/]+)/maps/(.+\\.thumb\\.jpg)$'), hiddenPrefix + 'collections/$1/maps/$2']
    ];
    for (const [pattern, replacement] of patterns) {
        if (pattern.test(originalPath)) return originalPath.replace(pattern, replacement);
    }
    return originalPath;
}
