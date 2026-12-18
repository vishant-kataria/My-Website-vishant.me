// Cartridge artwork is local and decorative. The adjacent project name labels the control.
type Cover = readonly [color: string, symbol: string]
const covers = new Map<number, Cover>([
  [24, ['var(--mint)', 'M-15-10H15V10H-15Z M-15-3H15 M-9 4H-3 M5 4L8 7L13 1']],
  [21, ['var(--pink)', 'M-4-8H-9A8 8 0 0 0-9 8H-4 M4-8H9A8 8 0 0 1 9 8H4 M-8 0H8']],
  [9, ['var(--blue)', 'M0-14L14-7V7L0 14L-14 7V-7Z M-14-7L0 0L14-7 M0 0V14']],
  [10, ['var(--yellow)', 'M-15-7H15V12H-15Z M-6-7V-13H6V-7 M-15 1H15 M0-1V4']],
  [11, ['#ff9d68', 'M0-13V5 M-8-3L0 5L8-3 M-13 6V12H13V6']],
  [12, ['var(--lav)', 'M-12-2H12V13H-12Z M-7-2V-7A7 7 0 0 1 7-7V-2 M0 4V8']]
])
const generic: Cover = ['var(--yellow)', 'M-8-8L-16 0L-8 8 M8-8L16 0L8 8 M3-12L-3 12']

export function folder(id: number): SVGSVGElement {
  const [color, symbol] = covers.get(id) ?? generic
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 128 104')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.classList.add('project-folder')
  svg.innerHTML = `
    <g stroke="var(--ink)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
      <rect x="11" y="25" width="112" height="74" rx="7" fill="var(--ink)"/>
      <path fill="${color}" d="M6 87V13Q6 6 13 6H45L56 17H111Q118 17 118 24V87Z"/>
      <rect x="13" y="24" width="98" height="28" rx="4" fill="var(--paper)" stroke-width="3"/>
      <rect x="6" y="32" width="112" height="62" rx="7" fill="${color}"/>
      <path d="M16 46H23M16 53H23M16 60H23M101 46H108M101 53H108M101 60H108" stroke-width="3"/>
      <rect x="33" y="41" width="58" height="42" rx="5" fill="var(--paper)" stroke-width="3"/>
      <path transform="translate(62 62)" fill="none" d="${symbol}"/>
    </g>`
  return svg
}
