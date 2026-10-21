// Renders Obsidian callouts (`> [!note] Title`) as styled boxes.
// Foldable callouts (`[!note]-` / `[!note]+`) and spoilers become <details>.

const MARKER = /^\[!([\w-]+)(?:[ \t]+([^\]\n]*?))?\]([+-]?)[ \t]*/;

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** @param {{ spoilerLevels?: string[] }} options */
export function remarkCallouts({ spoilerLevels = [] } = {}) {
  // A missing or unknown level sits above every named level, like in the sync.
  const levelNumber = (level) => {
    if (!level) return spoilerLevels.length + 1;
    if (/^\d+$/.test(level)) return Number(level);
    const i = spoilerLevels.findIndex((l) => l.toLowerCase() === level.toLowerCase());
    return i === -1 ? spoilerLevels.length + 1 : i + 1;
  };
  const spoilerLabel = (level) => {
    if (!level) return 'Spoiler';
    const n = levelNumber(level);
    return `Spoiler · ${spoilerLevels[n - 1] ?? level}`;
  };

  function convert(quote) {
    const first = quote.children[0];
    const text = first?.type === 'paragraph' ? first.children[0] : null;
    const match = text?.type === 'text' ? text.value.match(MARKER) : null;
    if (!match) return;

    const [, rawType, level, fold] = match;
    const type = rawType.toLowerCase();
    const spoiler = type === 'spoiler';
    const rest = text.value.slice(match[0].length);
    const newline = rest.indexOf('\n');
    const titleLine = (newline === -1 ? rest : rest.slice(0, newline)).trim();
    text.value = newline === -1 ? '' : rest.slice(newline + 1);
    if (!text.value) first.children.shift();
    if (!first.children.length) quote.children.shift();

    const title = spoiler ? spoilerLabel(level) : titleLine || capitalize(type);
    const collapsible = spoiler || fold !== '';
    quote.data = {
      hName: collapsible ? 'details' : 'div',
      hProperties: {
        className: ['callout', `callout-${type}`],
        dataCallout: type,
        // Spoiler text stays out of the search index so result snippets can't give it away.
        ...(spoiler ? { dataSpoilerLevel: String(levelNumber(level)), dataPagefindIgnore: 'all' } : {}),
        ...(fold === '+' ? { open: true } : {}),
      },
    };
    quote.children = [
      {
        type: 'calloutTitle',
        data: { hName: collapsible ? 'summary' : 'div', hProperties: { className: ['callout-title'] } },
        children: [{ type: 'text', value: title }],
      },
      { type: 'calloutContent', data: { hName: 'div', hProperties: { className: ['callout-content'] } }, children: quote.children },
    ];
  }

  function walk(node) {
    for (const child of node.children ?? []) {
      walk(child);
      if (child.type === 'blockquote') convert(child);
    }
  }

  return (tree) => walk(tree);
}
