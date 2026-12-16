export function comparison(version: 'before' | 'after') {
  const size = version === 'before' ? 53 : 34;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="172" viewBox="0 0 240 172">
    <rect width="240" height="172" rx="10" fill="#e4efea"/>
    <g font-family="system-ui,sans-serif" fill="#00594a">
      <text x="17" y="32" font-size="16" font-weight="600">Child Saver</text>
      <path d="M17 46H222" stroke="#00594a" opacity=".28"/>
      <text x="17" y="74" font-size="14">Annual interest</text>
      <text x="17" y="131" font-size="${size}" font-weight="600">4.25% AER</text>
      <text x="17" y="154" font-size="12">Variable rate</text>
    </g>
  </svg>`;
}
