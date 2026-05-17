import React, { type ReactNode } from 'react';

export function slugifyDocsHeading(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function headingIdFromChildren(children: ReactNode): string | undefined {
  const text = textFromReactNode(children).replace(/[`*_]/g, '').trim();
  return text.length > 0 ? slugifyDocsHeading(text) : undefined;
}

function textFromReactNode(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'bigint') return String(node);
  if (Array.isArray(node)) {
    const children = node as ReactNode[];
    return children.map((child) => textFromReactNode(child)).join('');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return textFromReactNode(props.children);
  }
  return '';
}
