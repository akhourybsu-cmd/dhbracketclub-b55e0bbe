// Original illustrations printed on the playbook's three tool keys.
export function FolioArt({ tool }: { tool: "pencil" | "dice" | "library" }) {
  return (
    <svg viewBox="0 0 84 58" aria-hidden="true" className="cs-folio-art" fill="none" stroke="#101e23"
      strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="42" cy="52" rx="30" ry="4" fill="#08141c" opacity=".42" stroke="none" />
      {tool === "pencil" ? (
        <>
          <g transform="rotate(-9 38 31)">
            <rect x="15" y="7" width="45" height="46" rx="4" fill="#b96436" />
            <rect x="19" y="11" width="37" height="37" rx="1" fill="#fff1c8" />
            <path d="M24 21H51M24 28H51M24 35H51M24 42H51" stroke="#d7bc8b" strokeWidth="1" />
            <path d="M28 16V9Q28 5 32 5H34Q36 0 40 5H43Q47 5 47 9V16Z" fill="#839ea9" />
            <path d="M32 10H43" stroke="#dcedde" />
            <circle cx="28" cy="40" r="2" fill="#26756c" /><circle cx="35" cy="40" r="2" fill="#26756c" />
            <circle cx="42" cy="40" r="2" fill="#26756c" />
            <path d="M27 25l4 4m0-4-4 4M38 25l4 4m0-4-4 4" stroke="#b45935" />
            <path d="M35 37V21H26M29 18L26 21 29 24" stroke="#275d58" />
          </g>
          <g transform="rotate(34 60 33)">
            <path d="M54 8H64V43L59 53 54 43Z" fill="#ffd37c" />
            <path d="M54 43L59 53 64 43 59 41Z" fill="#fff0ca" />
            <path d="M55 17H63V41L59 39 55 40Z" fill="#e78b36" stroke="none" />
            <path d="M56 17V39" stroke="#ffed9b" />
            <path d="M54 14V8Q54 5 57 5H61Q64 5 64 8V14Z" fill="#dd7253" />
            <path d="M54 14H64V18H54Z" fill="#d5dfc9" />
            <path d="M57 49H61L59 53Z" fill="#101e23" />
          </g>
        </>
      ) : tool === "dice" ? (
        <>
          <g transform="rotate(-10 31 27)">
            <path d="M13 15L34 5 52 14V35L31 45 13 35Z" fill="#cf6838" />
            <path d="M13 15L34 5 52 14 31 24Z" fill="#ffcf77" />
            <path d="M13 15L31 24V45L13 35Z" fill="#ef9048" />
            <g fill="#783826" stroke="none">
              <ellipse cx="25" cy="15" rx="3.5" ry="1.9" /><ellipse cx="40" cy="14" rx="3.5" ry="1.9" />
              <circle cx="18" cy="23" r="2.3" /><circle cx="22" cy="30" r="2.3" /><circle cx="26" cy="37" r="2.3" />
            </g>
          </g>
          <g transform="rotate(10 55 33)">
            <path d="M34 22L53 13 73 21V44L54 54 34 45Z" fill="#8daaa6" />
            <path d="M34 22L53 13 73 21 54 31Z" fill="#fff7d7" />
            <path d="M34 22L54 31V54L34 45Z" fill="#e5dcb9" />
            <g fill="#20454a" stroke="none">
              <ellipse cx="53" cy="22" rx="4" ry="2.2" />
              <circle cx="39" cy="31" r="2" /><circle cx="49" cy="35" r="2" />
              <circle cx="44" cy="38" r="2" /><circle cx="39" cy="41" r="2" /><circle cx="49" cy="45" r="2" />
              <ellipse cx="60" cy="41" rx="2" ry="2.6" /><ellipse cx="68" cy="32" rx="2" ry="2.6" />
            </g>
          </g>
        </>
      ) : (
        <g transform="rotate(-7 42 30)">
          <path d="M11 12L58 8 67 43 22 50Z" fill="#c27743" />
          <path d="M18 8L66 11 59 51 15 47Z" fill="#e1ca8a" />
          <path d="M21 12Q21 9 24 9H65V52H24Q21 52 21 49Z" fill="#276258" />
          <path d="M65 14H72V22H65Z" fill="#f9bd64" />
          <path d="M65 27H72V35H65Z" fill="#98d3d8" />
          <path d="M65 40H72V48H65Z" fill="#d77752" />
          <path d="M29 10V51" stroke="#163b3d" strokeWidth="3" />
          <path d="M18 17H25M18 30H25M18 43H25" stroke="#efdea8" strokeWidth="3" />
          <path d="M34 17H60M34 43H60" stroke="#87b597" />
          <g transform="rotate(-35 47 30)">
            <path d="M33 30Q47 14 61 30Q47 46 33 30Z" fill="#c97548" />
            <path d="M38 26V34M56 26V34M42 30H52M44 28V32M47 28V32M50 28V32" stroke="#fff2c8" strokeWidth="1.3" />
          </g>
        </g>
      )}
    </svg>
  );
}
