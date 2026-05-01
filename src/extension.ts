import * as vscode from 'vscode';
import { cycleCommand } from './cycle';
import { openPinnedPicker } from './pickerPinned';
import { openPinManager } from './pickerManage';

export interface ThemeInfo {
    id: string;
    label: string;
    uiTheme: string;
}

export function listAllThemes(): ThemeInfo[] {
    const seen = new Map<string, ThemeInfo>();
    for (const ext of vscode.extensions.all) {
        const themes = ext.packageJSON?.contributes?.themes;
        if (!Array.isArray(themes)) continue;
        for (const t of themes) {
            const label: string | undefined = t.label ?? t.id;
            const id: string | undefined = t.id ?? t.label;
            if (!id || !label) continue;
            seen.set(id, { id, label, uiTheme: t.uiTheme ?? 'vs-dark' });
        }
    }
    return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Find a theme by either id or label (back-compat for legacy pinned entries). */
export function findTheme(key: string): ThemeInfo | undefined {
    if (!key) return undefined;
    const all = listAllThemes();
    return all.find(t => t.id === key) ?? all.find(t => t.label === key);
}

export function uiThemeTag(uiTheme: string): string {
    switch (uiTheme) {
        case 'vs': return 'Light';
        case 'vs-dark': return 'Dark';
        case 'hc-light': return 'HC Light';
        case 'hc-black': return 'HC Dark';
        default: return uiTheme;
    }
}

export function getCurrentThemeLabel(): string {
    return vscode.workspace.getConfiguration('workbench').get<string>('colorTheme', '');
}

export async function setCurrentThemeLabel(label: string): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('workbench');
    const inspect = cfg.inspect<string>('colorTheme');
    let target: vscode.ConfigurationTarget = vscode.ConfigurationTarget.Global;
    if (inspect?.workspaceFolderValue !== undefined) {
        target = vscode.ConfigurationTarget.WorkspaceFolder;
    } else if (inspect?.workspaceValue !== undefined) {
        target = vscode.ConfigurationTarget.Workspace;
    }
    await cfg.update('colorTheme', label, target);
}

export function getPinned(): string[] {
    return vscode.workspace.getConfiguration('themePicker').get<string[]>('pinned', []);
}

export async function setPinned(pinned: string[]): Promise<void> {
    await vscode.workspace.getConfiguration('themePicker')
        .update('pinned', pinned, vscode.ConfigurationTarget.Global);
}

export function activate(context: vscode.ExtensionContext): void {
    const cfg = vscode.workspace.getConfiguration('themePicker');
    const alignment = cfg.get<string>('statusBar.alignment', 'right') === 'left'
        ? vscode.StatusBarAlignment.Left
        : vscode.StatusBarAlignment.Right;
    const priority = cfg.get<number>('statusBar.priority', 100);

    // For right alignment, higher priority = further left within the right group;
    // we want main on the LEFT of the chevron, so main gets the higher priority.
    // For left alignment, higher priority = further left, same arrangement.
    const mainItem = vscode.window.createStatusBarItem(alignment, priority + 1);
    const pickItem = vscode.window.createStatusBarItem(alignment, priority);

    mainItem.command = 'themePicker.cycle';
    pickItem.command = 'themePicker.openPicker';
    pickItem.text = '$(chevron-down)';

    const refresh = () => {
        const currentKey = getCurrentThemeLabel();
        const currentTheme = findTheme(currentKey);
        const currentDisplay = currentTheme?.label ?? currentKey ?? '(no theme)';
        const installed = new Set(listAllThemes().map(t => t.id));
        const pinnedAvailable = getPinned()
            .map(k => findTheme(k))
            .filter((t): t is ThemeInfo => !!t && installed.has(t.id));
        mainItem.text = `$(symbol-color) ${currentDisplay}`;
        if (pinnedAvailable.length === 0) {
            mainItem.tooltip = 'Theme Picker: no pinned themes available. Click to open the pin manager.';
        } else if (pinnedAvailable.length === 1) {
            const only = pinnedAvailable[0];
            mainItem.tooltip = only.id === currentTheme?.id
                ? `Theme Picker: only one pinned theme ("${only.label}"). Click to open the pin manager.`
                : `Theme Picker: switch to pinned theme "${only.label}"`;
        } else {
            const idx = currentTheme ? pinnedAvailable.findIndex(t => t.id === currentTheme.id) : -1;
            const next = pinnedAvailable[(idx + 1) % pinnedAvailable.length];
            mainItem.tooltip = idx >= 0
                ? `Theme Picker: cycle to "${next.label}"`
                : `Theme Picker: jump to first pinned theme "${pinnedAvailable[0].label}"`;
        }
        pickItem.tooltip = 'Theme Picker: open pinned themes picker';
        mainItem.show();
        pickItem.show();
    };

    refresh();
    // Workbench config can be incomplete at activation; refresh again shortly
    // and also whenever the active color theme actually changes.
    const delayed = setTimeout(refresh, 500);

    context.subscriptions.push(
        mainItem,
        pickItem,
        { dispose: () => clearTimeout(delayed) },
        vscode.window.onDidChangeActiveColorTheme(() => refresh()),
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('workbench.colorTheme') ||
                e.affectsConfiguration('themePicker.pinned')) {
                refresh();
            }
        }),
        vscode.commands.registerCommand('themePicker.cycle', cycleCommand),
        vscode.commands.registerCommand('themePicker.openPicker', openPinnedPicker),
        vscode.commands.registerCommand('themePicker.managePins', openPinManager),
        vscode.commands.registerCommand('themePicker.pinCurrent', async () => {
            const current = findTheme(getCurrentThemeLabel());
            if (!current) return;
            const pinned = getPinned();
            if (!pinned.includes(current.id)) {
                await setPinned([...pinned, current.id]);
                vscode.window.setStatusBarMessage(`Theme Picker: pinned "${current.label}"`, 2000);
            }
        }),
        vscode.commands.registerCommand('themePicker.unpinCurrent', async () => {
            const current = findTheme(getCurrentThemeLabel());
            if (!current) return;
            const pinned = getPinned();
            const next = pinned.filter(k => k !== current.id && k !== current.label);
            if (next.length !== pinned.length) {
                await setPinned(next);
                vscode.window.setStatusBarMessage(`Theme Picker: unpinned "${current.label}"`, 2000);
            }
        }),
    );
}

export function deactivate(): void { /* no-op */ }
