import { useId, useState } from 'react';
import { LumiArt } from '../scene/LumiSprite';
import portrait from '../illustrated/lumi-directional/lumi-portrait.png';

function RestoredPortrait() {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && <LumiArt />}
      <img src={portrait} alt="" hidden={!loaded}
        onLoad={() => setLoaded(true)} onError={() => setLoaded(false)} />
    </>
  );
}

export function LumiPortrait({ ghostCount, restored, onOpen }: {
  ghostCount: number; restored: boolean; onOpen: (opener: HTMLButtonElement) => void;
}) {
  const countId = useId();
  return (
    <button type="button" className="pw-portrait" aria-label="About Lumi" aria-describedby={countId} aria-haspopup="dialog"
      onClick={(event) => onOpen(event.currentTarget)}>
      <span className="pw-portrait__frame">{restored ? <RestoredPortrait /> : <LumiArt />}</span>
      <span className="pw-portrait__info">
        <span className="pw-portrait__name">Lumi</span>
        <span className="pw-portrait__sub" id={countId}><strong>{ghostCount}</strong> {ghostCount === 1 ? 'ghost' : 'ghosts'} waiting</span>
      </span>
    </button>
  );
}
