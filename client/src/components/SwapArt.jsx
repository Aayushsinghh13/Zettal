export default function SwapArt({ reversed, onSwap }) {
  return <button type="button" aria-label="Switch the skills in the search form" className={reversed ? 'swap-art reversed' : 'swap-art'} onClick={onSwap}>
<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 590 468">
<defs>
 <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".85" fill="#191918" opacity=".23"/></pattern>
 <path id="star" d="M0-31Q3-4 27 0Q3 4 0 31Q-3 4-27 0Q-3-4 0-31Z"/>
 <rect id="card" width="245" height="316" rx="20"/>
</defs>
<g stroke="#1c1c19" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="#1c1c19">
<path className="orbit" d="M71 340C-164 203 443 -49 553 133S151 514 63 362" strokeDasharray="6 9" strokeWidth="1.5" fill="none"/>
<use href="#star" className="glint" transform="translate(45 92) scale(.74)"/>
<use href="#star" className="glint" transform="translate(505 55) scale(.93)" fill="#ff5c2e"/>
<use href="#star" className="glint" transform="translate(549 82) scale(.36)"/>
<use href="#star" className="glint" transform="translate(133 416) scale(.65)" fill="#baafff"/>
<g className="coding-card"><g className="float-card">
<use href="#card" x="5" y="7"/><use href="#card" fill="#bdb2ff"/>
<path d="M1 54H244M1 258H244"/>
<path d="M1 55H244V257H1Z" fill="url(#dots)" stroke="none"/>
<text x="17" y="35" fontFamily="Arial" fontSize="22" fontWeight="bold" stroke="none">Coding</text>
<path d="M201 35l15-15m-15 0h15v15"/>
<g transform="translate(33 99)">
<rect x="5" y="6" width="175" height="117" rx="11"/>
<rect width="175" height="117" rx="11" fill="#fffaf0"/>
<path d="M0 24h175"/><circle cx="14" cy="12" r="3" fill="#fc6333"/><circle cx="26" cy="12" r="3" fill="#ffc340"/><circle cx="38" cy="12" r="3" fill="#bcaaff"/>
<path d="M64 52L40 71l24 18m47-37 24 19-24 18m-15-46-17 56" fill="none" strokeWidth="9"/>
</g>
<text x="17" y="293" stroke="none" fontSize="13" fontFamily="monospace" letterSpacing="2">SKILL / 01</text>
<path d="M179 285h44m-44 5h44m-44 5h44"/>
</g>
</g><g className="music-card"><g className="float-card">
<use href="#card" x="5" y="7"/><use href="#card" fill="#ff6737"/>
<path d="M1 54H244M1 258H244"/>
<path d="M1 55H244V257H1Z" fill="url(#dots)" stroke="none"/>
<text x="17" y="35" fontFamily="Arial" fontSize="22" fontWeight="bold" stroke="none">Guitar</text>
<path d="M201 35l15-15m-15 0h15v15"/>
<g transform="translate(120 159) rotate(36)">
<path d="M-10-25C-59-39-29 6-44 18C-99 80 21 107 47 60C65 22 23 23 30-8Q35-41 10-25Z" transform="translate(4 4)"/>
<path d="M-10-25C-59-39-29 6-44 18C-99 80 21 107 47 60C65 22 23 23 30-8Q35-41 10-25Z" fill="#ffe893"/>
<circle cy="16" r="20" fill="none"/><circle cy="16" r="14"/>
<rect x="-8" y="-80" width="16" height="73" rx="2"/>
<path d="M-8-75l-4-26h24l-4 26Z" fill="#ffe893"/>
<path d="M-16-96h5m-5 8h5m-5 8h5m22-16h5m-5 8h5m-5 8h5M-19 48h38" strokeWidth="5"/>
<path d="M-4-75V46M0-75V46M4-75V46" stroke="#fff" strokeWidth="1"/>
<path d="M-8-60H8M-8-48H8M-8-36H8M-8-24H8" stroke="#ffe893" strokeWidth="1"/>
</g>
<path d="M61 147v-32l23-7v29" fill="none" strokeWidth="4"/><ellipse cx="55" cy="147" rx="7" ry="5"/><ellipse cx="78" cy="137" rx="7" ry="5"/>
<use href="#star" className="glint" transform="translate(190 178) scale(.56)" fill="#fffaf0"/>
<text x="17" y="293" stroke="none" fontSize="13" fontFamily="monospace" letterSpacing="2">SKILL / 02</text>
<path d="M179 285h44m-44 5h44m-44 5h44"/>
</g>
</g><g className="swap-seal"><circle cy="4" r="43"/><circle r="43" fill="#edff86"/><path d="M-19-9h38L9-19M19 9h-38l10 10" strokeWidth="5" fill="none"/></g>
</g></svg>

  </button>;
}
