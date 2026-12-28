// A PDF page can't scroll sideways: whatever of a table is wider than it is cut
// off. Table layout never makes a column narrower than its longest word, so a
// table of paths, URLs and ids can be far wider than the page.

// Longer words may be broken. An IPv4 address (15) stays whole.
const LONG_WORD = /\S{17,}/g;
// A stretch up to and including its punctuation, where a break reads well.
const SEGMENT = /[^/\\._\-?&=,:;@|+%]*[/\\._\-?&=,:;@|+%]+|[^/\\._\-?&=,:;@|+%]+/g;
// A longer segment is broken into even pieces of at most this.
const MAX_PIECE = 16;

/** The offsets in `text` where a line may break inside its long words. */
function breakOffsets(text: string): number[] {
  const offsets: number[] = [];
  for (const word of text.matchAll(LONG_WORD)) {
    let at = word.index;
    const end = at + word[0].length;
    for (const segment of word[0].match(SEGMENT) ?? []) {
      const size = Math.ceil(segment.length / Math.ceil(segment.length / MAX_PIECE));
      for (let i = size; i < segment.length; i += size) offsets.push(at + i);
      at += segment.length;
      if (at < end) offsets.push(at);
    }
  }
  // Never between the two halves of one character.
  return offsets.filter((i) => !/[\uDC00-\uDFFF]/.test(text.charAt(i)));
}

// With <wbr>, which adds nothing to the text copied out of the PDF.
function addBreakOpportunities(table: HTMLTableElement): void {
  const walker = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    // Math and diagrams are drawings, not text to wrap.
    if (text.parentElement?.closest('.katex, svg, style')) continue;
    // Last first, so the earlier offsets still hold.
    for (const offset of breakOffsets(text.data).reverse()) {
      text.parentNode!.insertBefore(document.createElement('wbr'), text.splitText(offset));
    }
  }
}

/**
 * Make the tables of `content`, a detached copy of the preview, fit a page whose
 * text column is `width` CSS px wide. One that already does is left alone. A
 * wider one gets smaller text and may break its long words; one that is still
 * too wide (many columns, large images) is scaled down.
 */
export function fitTables(content: HTMLElement, width: number): void {
  if (!content.querySelector('table')) return;
  const saved = content.getAttribute('style');
  // Laid out off-screen at the page's width to be measured. It's added and
  // removed in one task, so it never paints.
  content.setAttribute(
    'style',
    `position: fixed; top: 0; left: -100000px; width: ${width}px; height: auto;` +
      ' padding: 0; overflow: visible;',
  );
  document.body.append(content);
  try {
    for (const table of Array.from(content.querySelectorAll('table'))) {
      const right = content.getBoundingClientRect().right;
      const overflows = (): boolean => table.getBoundingClientRect().right > right + 0.5;
      if (!overflows()) continue;
      table.classList.add('fit-page');
      addBreakOpportunities(table);
      // Borders don't scale with the rest, so it can take another pass.
      let zoom = 1;
      for (let pass = 0; pass < 3 && overflows(); pass++) {
        const box = table.getBoundingClientRect();
        zoom = Math.floor(zoom * ((right - box.left) / box.width) * 1000) / 1000;
        table.style.zoom = String(zoom);
      }
    }
  } finally {
    content.remove();
    if (saved === null) content.removeAttribute('style');
    else content.setAttribute('style', saved);
  }
}
