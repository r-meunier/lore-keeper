import { describe, expect, it } from 'vitest';
import { remarkCallouts } from '../src/markdown/callouts.js';

// Minimal mdast for `> first line\n> rest` with optional extra paragraphs.
const quote = (text, ...more) => ({
  type: 'root',
  children: [
    {
      type: 'blockquote',
      children: [
        { type: 'paragraph', children: [{ type: 'text', value: text }] },
        ...more.map((value) => ({ type: 'paragraph', children: [{ type: 'text', value }] })),
      ],
    },
  ],
});

const run = (tree, options) => {
  remarkCallouts(options)(tree);
  return tree.children[0];
};

const titleOf = (node) => node.children[0].children[0].value;
const contentOf = (node) => node.children[1].children;

describe('callouts', () => {
  it('turns a callout into a titled box and keeps the body', () => {
    const node = run(quote('[!warning] Mind the tide\nThe causeway floods at dusk.'));
    expect(node.data.hName).toBe('div');
    expect(node.data.hProperties.className).toEqual(['callout', 'callout-warning']);
    expect(titleOf(node)).toBe('Mind the tide');
    expect(contentOf(node)[0].children[0].value).toBe('The causeway floods at dusk.');
  });

  it('defaults the title to the callout type', () => {
    const node = run(quote('[!note]', 'Body paragraph.'));
    expect(titleOf(node)).toBe('Note');
    expect(contentOf(node)).toHaveLength(1);
  });

  it('makes foldable callouts collapsible, open with +', () => {
    expect(run(quote('[!info]- Closed')).data.hName).toBe('details');
    expect(run(quote('[!info]- Closed')).data.hProperties.open).toBeUndefined();
    expect(run(quote('[!info]+ Open')).data.hProperties.open).toBe(true);
  });

  it('renders spoilers collapsed with the level name', () => {
    const node = run(quote('[!spoiler 2]\nThe coast moved.'), { spoilerLevels: ['Book 1', 'Book 2'] });
    expect(node.data.hName).toBe('details');
    expect(node.data.hProperties.dataSpoilerLevel).toBe('2');
    expect(node.data.hProperties.dataPagefindIgnore).toBe('all');
    expect(node.children[0].data.hName).toBe('summary');
    expect(titleOf(node)).toBe('Spoiler · Book 2');
    const named = run(quote('[!spoiler book 1]\nx'), { spoilerLevels: ['Book 1', 'Book 2'] });
    expect(named.data.hProperties.dataSpoilerLevel).toBe('1');
    expect(titleOf(named)).toBe('Spoiler · Book 1');
  });

  it('puts unknown or missing spoiler levels above every named level', () => {
    const options = { spoilerLevels: ['Book 1', 'Book 2'] };
    const unknown = run(quote('[!spoiler Book 9]\nx'), options);
    expect(unknown.data.hProperties.dataSpoilerLevel).toBe('3');
    expect(titleOf(unknown)).toBe('Spoiler · Book 9');
    expect(run(quote('[!spoiler]\nx'), options).data.hProperties.dataSpoilerLevel).toBe('3');
  });

  it('leaves ordinary quotes alone', () => {
    const node = run(quote('Just a quote.'));
    expect(node.data).toBeUndefined();
    expect(node.children[0].children[0].value).toBe('Just a quote.');
  });
});
