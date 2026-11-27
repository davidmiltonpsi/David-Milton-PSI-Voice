export type WorkspaceTab = 'studio' | 'lab' | 'voices' | 'history' | 'diagnostics';

export interface WorkspaceTabShortcut {
  tab: WorkspaceTab;
  digit: '1' | '2' | '3' | '4' | '5';
  code: 'Digit1' | 'Digit2' | 'Digit3' | 'Digit4' | 'Digit5';
  label: string;
  shortcutLabel: string;
  ariaKeyShortcut: string;
}

export const WORKSPACE_TAB_SHORTCUTS: readonly WorkspaceTabShortcut[] = [
  {
    tab: 'studio',
    digit: '1',
    code: 'Digit1',
    label: 'Estúdio',
    shortcutLabel: 'Ctrl+1',
    ariaKeyShortcut: 'Control+1',
  },
  {
    tab: 'lab',
    digit: '2',
    code: 'Digit2',
    label: 'Laboratório',
    shortcutLabel: 'Ctrl+2',
    ariaKeyShortcut: 'Control+2',
  },
  {
    tab: 'voices',
    digit: '3',
    code: 'Digit3',
    label: 'Vozes',
    shortcutLabel: 'Ctrl+3',
    ariaKeyShortcut: 'Control+3',
  },
  {
    tab: 'history',
    digit: '4',
    code: 'Digit4',
    label: 'Histórico',
    shortcutLabel: 'Ctrl+4',
    ariaKeyShortcut: 'Control+4',
  },
  {
    tab: 'diagnostics',
    digit: '5',
    code: 'Digit5',
    label: 'Testes',
    shortcutLabel: 'Ctrl+5',
    ariaKeyShortcut: 'Control+5',
  },
] as const;

export interface ShortcutKeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isAltGraph?: boolean;
  isEditableTarget?: boolean;
}

/**
 * Resolves global keyboard shortcuts for fast workspace tab switching.
 * - Supports Ctrl+1..5 anywhere (safely ignoring AltGr / Ctrl+Alt used on pt-BR ABNT2 keyboards for ¹²³).
 * - Supports Alt+1..5 outside editable fields as a browser-safe fallback.
 */
export function resolveWorkspaceTabShortcut(
  event: ShortcutKeyEventLike
): WorkspaceTab | null {
  if (event.shiftKey || event.metaKey || event.isAltGraph) {
    return null;
  }

  // Never intercept Ctrl+Alt (AltGr on Windows ABNT2 keyboards types ¹, ², ³)
  if (event.ctrlKey && event.altKey) {
    return null;
  }

  const isCtrlOnly = event.ctrlKey && !event.altKey;
  const isAltOnly = event.altKey && !event.ctrlKey;

  if (!isCtrlOnly && !isAltOnly) {
    return null;
  }

  // Protect Option/Alt + digit typing inside inputs/textareas on macOS
  if (isAltOnly && event.isEditableTarget) {
    return null;
  }

  const match = WORKSPACE_TAB_SHORTCUTS.find(
    (entry) => entry.digit === event.key || (event.code && entry.code === event.code)
  );

  return match ? match.tab : null;
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
