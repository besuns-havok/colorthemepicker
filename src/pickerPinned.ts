import * as vscode from 'vscode';
import {
    findTheme,
    getCurrentThemeLabel,
    getPinned,
    listAllThemes,
    setCurrentThemeLabel,
    ThemeInfo,
    uiThemeTag,
} from './extension';

interface PickItem extends vscode.QuickPickItem {
    kind?: vscode.QuickPickItemKind;
    action?: 'manage' | 'all' | 'apply';
    themeId?: string;
}

export async function openPinnedPicker(): Promise<void> {
    const pinnedKeys = getPinned();
    const current = findTheme(getCurrentThemeLabel());
    const includeAll = vscode.workspace.getConfiguration('themePicker')
        .get<boolean>('includeAllThemesEntry', true);

    const allById = new Map(listAllThemes().map(t => [t.id, t]));

    const items: PickItem[] = [];

    if (pinnedKeys.length === 0) {
        items.push({
            label: '$(info) No pinned themes yet \u2014 press Enter to manage pins',
            action: 'manage',
            alwaysShow: true,
        });
    } else {
        for (const key of pinnedKeys) {
            const info: ThemeInfo | undefined = allById.get(key) ?? findTheme(key);
            const installed = !!info;
            const isCurrent = !!info && info.id === current?.id;
            const display = info?.label ?? key;
            items.push({
                label: `${isCurrent ? '$(check) ' : '       '}${display}`,
                description: installed ? uiThemeTag(info!.uiTheme) : '$(warning) not installed',
                action: installed ? 'apply' : undefined,
                themeId: info?.id,
            });
        }
    }

    items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
    items.push({
        label: '$(star) Manage pinned themes\u2026',
        action: 'manage',
        alwaysShow: true,
    });
    if (includeAll) {
        items.push({
            label: '$(list-unordered) Pick from all themes\u2026',
            description: 'Opens the built-in VS Code theme picker',
            action: 'all',
            alwaysShow: true,
        });
    }

    const qp = vscode.window.createQuickPick<PickItem>();
    qp.title = 'Pinned Themes';
    qp.placeholder = 'Select a pinned theme (applied on Enter)';
    qp.matchOnDescription = true;
    qp.items = items;

    qp.onDidAccept(async () => {
        const sel = qp.selectedItems[0];
        if (!sel || !sel.action) return;
        qp.hide();
        switch (sel.action) {
            case 'apply':
                if (sel.themeId && sel.themeId !== current?.id) {
                    await setCurrentThemeLabel(sel.themeId);
                }
                break;
            case 'manage':
                await vscode.commands.executeCommand('themePicker.managePins');
                break;
            case 'all':
                await vscode.commands.executeCommand('workbench.action.selectTheme');
                break;
        }
    });
    qp.onDidHide(() => qp.dispose());
    qp.show();
}
