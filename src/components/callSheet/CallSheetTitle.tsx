import "./call-sheet-title.css";

// Eight cut-corner block letters make one hand-set mark at every viewport size.
export function CallSheetWordmark() {
  return (
    <span className="cs-cover-wordmark" aria-hidden="true">
      <span className="cs-cover-words">
        <svg className="cs-cover-call" viewBox="0 0 146 50" fill="currentColor" focusable="false">
          <g transform="translate(7 1) skewX(-7)">
            <path d="M7 0h29v11H15l-3 3v20l3 3h21v11H7l-7-7V7Z" />
            <path fillRule="evenodd" d="M50 0h17l11 48H65l-2-10H52l-2 10H38Zm8 12-4 17h8Z" />
            <path d="M81 0h12v37h15v11H81ZM113 0h12v37h13v11h-25Z" />
          </g>
        </svg>
        <svg className="cs-cover-sheet" viewBox="0 0 190 50" fill="currentColor" focusable="false">
          <g transform="translate(7 1) skewX(-7)">
            <path d="M7 0h28v10H14l-2 2v5l2 2h14l7 7v15l-7 7H0V37h21l2-2v-4l-2-2H7l-7-7V7Z" />
            <path d="M41 0h12v18h11V0h12v48H64V29H53v19H41ZM82 0h31v10H94v8h16v11H94v8h19v11H82ZM119 0h31v10h-19v8h16v11h-16v8h19v11h-31ZM154 0h30v11h-9v37h-12V11h-9Z" />
          </g>
        </svg>
      </span>
      <span className="cs-cover-football">Football</span>
    </span>
  );
}

export function CallSheetCoverPhoto() {
  return (
    <img
      className="cs-kickoff-photo"
      src="/games/call-sheet/under-lights.webp"
      alt=""
      loading="eager"
      decoding="async"
      onError={({ currentTarget }) => {
        if (currentTarget.getAttribute("src") !== "/games/call-sheet/sideline.webp") {
          currentTarget.src = "/games/call-sheet/sideline.webp";
        }
      }}
    />
  );
}
