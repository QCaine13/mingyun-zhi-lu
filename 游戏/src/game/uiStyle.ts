// Browser-only style injector for shared UI theme tokens.
import { UI_THEME_CSS } from './uiTheme.ts';

export function injectUiThemeCss(): void {
  if (typeof document === 'undefined' || document.getElementById('qmx-ui-theme-css')) return;
  const style = document.createElement('style');
  style.id = 'qmx-ui-theme-css';
  style.textContent = UI_THEME_CSS;
  document.head.appendChild(style);
}
