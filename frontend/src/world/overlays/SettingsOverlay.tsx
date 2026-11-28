import { AutomationToggle } from '../../shell/AutomationToggle';
import { useAutomation } from '../../shell/useAutomation';
import { useProviderStatus } from '../../ai/PrivacyNotice';
import { ConnectedApps } from '../../shell/ConnectedApps';

function LiveSettings() {
  const provider = useProviderStatus();
  const automation = useAutomation(true);
  const label = provider.loading ? 'Checking…' : provider.mode === 'openai' ? 'Real AI (OpenAI): images are sent only after you allow it per screenshot'
    : provider.mode === 'fake' ? 'Fake AI: simulated, nothing leaves your machine' : 'Unknown: AI actions stay closed';
  return (
    <>
      <p><strong>AI provider</strong> <span className="pw-badge-text" data-testid="provider-badge">{label}</span></p>
      <AutomationToggle automation={automation} providerMode={provider.mode} />
      <h3>Connected apps</h3>
      <ConnectedApps />
    </>
  );
}

export function SettingsOverlay({ synthetic, mouseFollow, reducedMotion, onMouseFollow }: {
  synthetic: boolean; mouseFollow: boolean; reducedMotion: boolean; onMouseFollow: (enabled: boolean) => void;
}) {
  return (
    <div>
      <div className="pw-mouse-follow">
        <label>
          <input type="checkbox" checked={mouseFollow && !reducedMotion} disabled={reducedMotion}
            onChange={(event) => onMouseFollow(event.currentTarget.checked)} aria-describedby="pw-mouse-follow-description" />
          Mouse Follow
        </label>
        <p id="pw-mouse-follow-description">{reducedMotion
          ? 'Paused by your system’s reduced-motion preference. Keyboard movement and touch guidance are still available.'
          : 'Lumi follows the mouse over open ground. This preference is saved in this browser.'}</p>
      </div>
      {synthetic ? (
        <p role="note">Provider and automation settings are read from the backend, which demo data does not use. Open the world with the backend running to see them.</p>
      ) : <LiveSettings />}
      <p><a className="pw-btn" href="?">Open List View</a></p>
    </div>
  );
}
