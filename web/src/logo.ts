// Wohn's wordmark (FUN-170; the person, 12-13, of round 6: "this is it!! it's good"): plain "wohn" in Nunito 900, letter-spacing
// -0.02em, with one amber dot over the o, the block's button, a light left on. Its letters are outlines (made once from
// Nunito, OFL, shaped with its kerning; docs/09-logo.md), so the page needs no font. Units: the font's, 1000 to the em;
// the ink from 0,0, the baseline at y 889 (the round letters dip 11 below it).
export const WORDMARK = { w: 2539, h: 900, dot: { x: 1105, y: 85, r: 85 }, d: "M245 898Q211 898 186 882Q161 865 146 830L10 501Q-3 470 1 445Q5 419 25 403Q46 388 82 388Q113 388 133 402Q153 417 169 459L265 711H244L345 440Q355 413 372 400Q390 388 417 388Q446 388 463 401Q480 414 490 440L591 711H573L670 453Q684 415 706 401Q728 388 753 388Q787 388 805 404Q823 420 826 446Q828 472 815 502L680 829Q666 864 641 881Q616 898 582 898Q547 898 522 881Q498 864 483 829L373 554H446L342 827Q328 863 304 881Q280 898 245 898ZM1115 900Q1033 900 972 869Q911 838 877 780Q843 722 843 643Q843 583 862 536Q881 488 917 454Q953 421 1003 403Q1053 386 1115 386Q1197 386 1258 417Q1319 448 1353 505Q1386 563 1386 643Q1386 702 1367 750Q1348 798 1312 831Q1277 865 1226 883Q1176 900 1115 900ZM1115 769Q1142 769 1163 756Q1184 742 1195 715Q1207 687 1207 643Q1207 576 1181 547Q1155 517 1115 517Q1088 517 1067 530Q1046 543 1034 571Q1022 598 1022 643Q1022 709 1048 739Q1074 769 1115 769ZM1536 898Q1494 898 1471 875Q1448 852 1448 808V265Q1448 221 1471 198Q1494 175 1536 175Q1579 175 1602 198Q1626 221 1626 265V483H1610Q1634 436 1679 411Q1723 386 1780 386Q1839 386 1877 408Q1915 431 1934 478Q1953 526 1953 598V808Q1953 852 1930 875Q1907 898 1864 898Q1821 898 1798 875Q1775 852 1775 808V605Q1775 560 1759 541Q1744 522 1714 522Q1674 522 1650 547Q1626 573 1626 616V808Q1626 898 1536 898ZM2122 898Q2080 898 2057 875Q2034 852 2034 808V477Q2034 434 2056 411Q2079 388 2121 388Q2163 388 2185 411Q2207 434 2207 477V524L2196 483Q2220 436 2265 411Q2309 386 2366 386Q2425 386 2463 408Q2501 431 2520 478Q2539 526 2539 598V808Q2539 852 2516 875Q2493 898 2450 898Q2407 898 2384 875Q2361 852 2361 808V605Q2361 560 2345 541Q2330 522 2300 522Q2260 522 2236 547Q2212 573 2212 616V808Q2212 898 2122 898Z" };
export const DAY = { ink: "#2A2622", dot: "#F2A93B" }, NIGHT = { ink: "#F3EADB", dot: "#FFC56A" };

/** the wordmark as an inline SVG, its height set by the CSS */
export function wordmarkSvg(c = DAY, label = "wohn"): string {
  const W = WORDMARK;
  return `<svg class="wordmark" viewBox="0 0 ${W.w} ${W.h}" role="img" aria-label="${label}"><path fill="${c.ink}" d="${W.d}"/><circle cx="${W.dot.x}" cy="${W.dot.y}" r="${W.dot.r}" fill="${c.dot}"/></svg>`;
}

/** drawn on a canvas, h pixels tall with its top left at x, y (the dot left out with dot: false, for one that glows) */
export function drawWordmark(g: CanvasRenderingContext2D, x: number, y: number, h: number, c = DAY, dot = true) {
  const W = WORDMARK, k = h / W.h;
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = c.ink; g.fill(new Path2D(W.d));
  if (dot) { g.fillStyle = c.dot; g.beginPath(); g.arc(W.dot.x, W.dot.y, W.dot.r, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
