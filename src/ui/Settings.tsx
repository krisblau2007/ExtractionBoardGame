import { useState } from 'react';
import { Modal } from './Modal';

/** `tutorialTips`: hints for new players, which a veteran can turn off to cut clutter. */
export interface Settings { confirmPrep: boolean; confirmAttack: boolean; tutorialTips: boolean }
const STORE = 'settings';

export function useSettings(): [Settings, (s: Settings) => void] {
  const [settings, set] = useState<Settings>(() => {
    const defaults = { confirmPrep: true, confirmAttack: true, tutorialTips: true };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') };
    } catch {
      return defaults;
    }
  });
  return [settings, (s) => {
    set(s);
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* Storage is blocked; the setting lasts until the page closes. */ }
  }];
}

export function SettingsDialog({ settings, change, onClose }: { settings: Settings; change: (s: Settings) => void; onClose: () => void }) {
  return (
    <Modal title="Settings" onClose={onClose}>
      <label className="setting">
        <input type="checkbox" checked={settings.confirmPrep} onChange={(e) => change({ ...settings, confirmPrep: e.target.checked })} />
        <span>Confirmation on action selection in prep rooms</span>
      </label>
      <label className="setting">
        <input type="checkbox" checked={settings.confirmAttack} onChange={(e) => change({ ...settings, confirmAttack: e.target.checked })} />
        <span>Confirm attack targets (click the enemy again, or Confirm attack)</span>
      </label>
      <label className="setting">
        <input type="checkbox" checked={settings.tutorialTips} onChange={(e) => change({ ...settings, tutorialTips: e.target.checked })} />
        <span>Show tutorial tool tips (hints for new players, such as how to move the view, or why an enemy's tooltip shows its base numbers)</span>
      </label>
      <div className="buttons"><button onClick={onClose}>Close</button></div>
    </Modal>
  );
}
