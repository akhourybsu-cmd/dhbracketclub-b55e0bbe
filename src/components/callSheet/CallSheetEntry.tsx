import { Link } from "react-router-dom";
import { CallSheetCoverPhoto, CallSheetWordmark } from "./CallSheetTitle";
import "./kickoff-opening.css";

export function CallSheetEntry({ failed = false }: { failed?: boolean }) {
  return (
    <main className="cs-kickoff cs-kickoff-entry">
      <CallSheetCoverPhoto />
      <span className="cs-stadium-rain" aria-hidden="true" />
      <div className="cs-kickoff-shade" aria-hidden="true" />
      <div className="cs-kickoff-lockup">
        <h1 aria-label="Call Sheet Football"><CallSheetWordmark /></h1>
        {failed ? (
          <div className="cs-entry-message" role="alert">
            <p>The clubhouse couldn’t open.</p>
            <button className="cs-entry-retry" type="button" onClick={() => window.location.reload()}>Try again</button>
          </div>
        ) : (
          <p className="cs-entry-message" role="status">
            <span className="cs-entry-signal" aria-hidden="true"><i /><i /><i /></span>
            Opening the clubhouse…
          </p>
        )}
      </div>
      <div className="cs-kickoff-base">
        <span className="cs-kickoff-hashes" aria-hidden="true" />
        <Link className="cs-entry-exit" to="/dh-games">Return to DH Games</Link>
      </div>
    </main>
  );
}
