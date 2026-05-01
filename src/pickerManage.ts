import * as vscode from 'vscode';
import { getPinned, listAllThemes, setPinned, uiThemeTag } from './extension';

interface ManageItem extends vscode.QuickPickItem {
    themeId: string;
}

const PINNED_BTN: vscode.QuickInputButton = {
    iconPath: new vscode.ThemeIcon('star-full'),
    tooltip: 'Pinned — click to unpin',
};
const UNPINNED_BTN: vscode.QuickInputButton = {
    iconPath: new vscode.ThemeIcon('star'),
    tooltip: 'Click to pin',
};

function buildItems(pinnedIds: ReadonlySet<string>): ManageItem[] {
    return listAllThemes().map(t => {
        const isPinned = pinnedIds.has(t.id);
        return {
            label: `${isPinned ? '$(star-full)' : '$(star)'} ${t.label}`,
            description: uiThemeTag(t.uiTheme),
            themeId: t.id,
            buttons: [isPinned ? PINNED_BTN : UNPINNED_BTN],
        };
    });
}

/** Normalize legacy pinned entries (which may be labels) into ids. */
function normalizePinned(): { ids: string[]; changed: boolean } {
    const all = listAllThemes();
    const byId = new Map(all.map(t => [t.id, t]));
    const byLabel = new Map(all.map(t => [t.label, t]));
    const out: string[] = [];
    let changed = false;
    for (const k of getPinned()) {
        if (byId.has(k)) {
            out.push(k);
        } else if (byLabel.has(k)) {
            out.push(byLabel.get(k)!.id);
            changed = true;
        } else {
            out.push(k); // unknown — keep verbatim so the user can clean up
        }
    }
    return { ids: out, changed };
}

export async function openPinManager(): Promise<void> {
    const qp = vscode.window.createQuickPick<ManageItem>();
    qp.title = 'Manage Pinned Themes';
    qp.placeholder = 'Click the star to pin/unpin. Pressing Enter on an item also toggles it.';
    qp.matchOnDescription = true;
    qp.ignoreFocusOut = true;

    const initial = normalizePinned();
    if (initial.changed) await setPinned(initial.ids);
    let pinned = new Set(initial.ids);
    qp.items = buildItems(pinned);

    let toggling = false;
    const togglePin = async (id: string) => {
        if (toggling) return;
        toggling = true;
        try {
            const list = getPinned();
            const next = list.includes(id) ? list.filter(k => k !== id) : [...list, id];
            await setPinned(next);
            pinned = new Set(next);
            const activeIds = new Set(qp.activeItems.map(i => i.themeId));
            qp.items = buildItems(pinned);
            if (activeIds.size > 0) {
                const restored = qp.items.filter(i => activeIds.has(i.themeId));
                if (restored.length > 0) qp.activeItems = restored;
            }
        } finally {
            toggling = false;
        }
    };

    qp.onDidTriggerItemButton(async e => { await togglePin(e.item.themeId); });
    qp.onDidAccept(async () => {
        const sel = qp.selectedItems[0];
        if (sel) await togglePin(sel.themeId);
    });
    qp.onDidHide(() => qp.dispose());
    qp.show();
}
