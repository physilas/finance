// Keep recovery independent of the game modules: failed imports still show help.
const boot = document.querySelector('#boot');
const status = document.querySelector('#boot-status');
const progress = document.querySelector('#boot-progress');
const recovery = document.querySelector('#boot-recovery');
const paused = document.querySelector('#boot-paused');
let recoveryTimer, openPaused, suspendedSheet;

export function showLoading(onPaused) {
  clearTimeout(recoveryTimer);
  const sheet = document.querySelector('#sheet');
  if (sheet?.open) {
    suspendedSheet = { sheet, scroll: sheet.scrollTop, focus: document.activeElement };
    sheet.close();
  }
  openPaused = onPaused;
  paused.hidden = !onPaused;
  recovery.hidden = true;
  boot.hidden = false;
  status.textContent = 'Dein Spiel wird geöffnet …';
  progress.hidden = false;
  progress.removeAttribute('value');
  recoveryTimer = setTimeout(() => { recovery.hidden = false; }, 10000);
}
export function showProgress(done, total) {
  if (!total) return;
  progress.max = total;
  progress.value = done;
  status.textContent = `Offline-Zeit wird berechnet … ${Math.floor(done / total * 100)} %`;
}
export function hideLoading() {
  clearTimeout(recoveryTimer);
  openPaused = null;
  boot.hidden = true;
  if (suspendedSheet) {
    const { sheet, scroll, focus } = suspendedSheet;
    suspendedSheet = null;
    sheet.showModal();
    if (focus?.isConnected) focus.focus({ preventScroll: true });
    sheet.scrollTop = scroll;
  }
}
export function showStartupError(error) {
  console.error('KAPITAL konnte nicht geöffnet werden:', error);
  window.dispatchEvent(new Event('kapital-error'));
  const sheet = document.querySelector('#sheet');
  if (sheet?.open) sheet.close();
  clearTimeout(recoveryTimer);
  boot.hidden = false;
  progress.hidden = true;
  status.textContent = 'Dein Spiel konnte nicht geöffnet werden. Sichere deinen Spielstand und suche mit Internetverbindung nach einem Update.';
  recovery.hidden = false;
  openPaused = null;
  paused.hidden = true;
}
paused.addEventListener('click', () => openPaused?.());
window.addEventListener('error', event => { if (event.error) showStartupError(event.error); });
window.addEventListener('unhandledrejection', event => showStartupError(event.reason));

showLoading();
void import('./app.js').catch(showStartupError);
