import { ConnectedApps } from '../../shell/ConnectedApps';

export function PortalInfo({ synthetic }: { synthetic: boolean }) {
  return (
    <section className="pw-portal-apps" aria-label="App connections" tabIndex={0}>
      <h3>Connected apps</h3>
      {synthetic ? (
        <p role="status">Demo preview. Switch to your workspace to manage app connections.</p>
      ) : (
        <>
          <p>Each approved action needs its own Run confirmation. Gmail creates drafts.</p>
          <ConnectedApps />
        </>
      )}
    </section>
  );
}
