// Reader-side spoiler hiding.
//
// <html data-read-up-to="N"> holds how far the reader has read (0 = nothing,
// levels.length + 1 = show everything). Elements with data-spoiler-level above
// N are hidden by the CSS below, which is generated per site so it works
// before any JavaScript runs: no flash of spoilers on page load.

export const STORAGE_KEY = 'lorekeeper:read-up-to';

/**
 * CSS that hides `.when-shown` and shows `.when-hidden` inside any element whose
 * spoiler level is above what the reader chose, unless the reader revealed it.
 * @param {number} levelCount number of named spoiler levels
 */
export function spoilerCss(levelCount) {
  if (!levelCount) return '';
  const hidden = [];
  for (let readUpTo = 0; readUpTo <= levelCount; readUpTo++) {
    for (let level = readUpTo + 1; level <= levelCount + 1; level++) {
      hidden.push(`html[data-read-up-to="${readUpTo}"] [data-spoiler-level="${level}"]:not([data-revealed])`);
    }
  }
  const list = hidden.join(',\n');
  return `:is(${list}) .when-shown { display: none !important; }\n:is(${list}) .when-hidden { display: block; }`;
}
