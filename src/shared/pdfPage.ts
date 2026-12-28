// The PDF export's page: main prints it, the renderer fits tables to it.
export const PDF_PAGE = { size: 'A4', widthInches: 8.27, marginInches: 0.5 } as const;

/** The width of the page's text column, in CSS px (96 to the inch). */
export const PDF_TEXT_WIDTH = Math.floor((PDF_PAGE.widthInches - 2 * PDF_PAGE.marginInches) * 96);
