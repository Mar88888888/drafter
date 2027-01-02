import { useEffect, useState } from 'react';

/** The link of the room, with a button that copies it. */
export function RoomLink({ link, waiting }: { link: string; waiting: boolean }) {
  /** Counts the copies, so that another one starts the 2 seconds again. 0 is "not copied". */
  const [copies, setCopies] = useState(0);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (copies === 0) return;
    const timer = setTimeout(() => setCopies(0), 2000);
    return () => clearTimeout(timer);
  }, [copies]);

  async function copy() {
    try {
      // Browsers leave the clipboard out on pages without HTTPS, which also ends up below.
      await navigator.clipboard.writeText(link);
      setRefused(false);
      setCopies((count) => count + 1);
    } catch {
      setCopies(0);
      setRefused(true);
    }
  }

  return (
    <div className={waiting ? 'invite' : 'invite small'}>
      <p>
        {waiting ? 'Send this link to your friend: ' : 'Link to this room: '}
        <a href={link}>{link}</a>
      </p>
      <button className="copy" onClick={() => void copy()}>
        {copies > 0 ? 'Copied' : 'Copy link'}
      </button>
      {refused && (
        <p role="alert">Your browser did not copy the link. Select it and copy it by hand.</p>
      )}
    </div>
  );
}
