import * as vscode from 'vscode';
import { findTheme, getCurrentThemeLabel, getPinned, listAllThemes, setCurrentThemeLabel, ThemeInfo } from './extension';

export async function cycleCommand(): Promise<void> {
    const installed = new Set(listAllThemes().map(t => t.id));
    const available = getPinned()
        .map(k => findTheme(k))
        .filter((t): t is ThemeInfo => !!t && installed.has(t.id));

    if (available.length === 0) {
        vscode.window.setStatusBarMessage(
            'Theme Picker: no pinned themes available — opening pin manager…', 3000);
        await vscode.commands.executeCommand('themePicker.managePins');
        return;
    }

    const current = findTheme(getCurrentThemeLabel());
    const idx = current ? available.findIndex(t => t.id === current.id) : -1;
    const next = idx < 0 ? available[0] : available[(idx + 1) % available.length];
    if (next.id !== current?.id) {
        await setCurrentThemeLabel(next.id);
    }
}
