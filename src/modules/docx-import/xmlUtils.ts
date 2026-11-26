export interface XmlNode {
  name: string;
  localName: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

export function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function parseAttributes(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrStr)) !== null) {
    const key = m[1];
    const val = decodeXmlEntities(m[2] ?? m[3] ?? '');
    attrs[key] = val;
    const colonIdx = key.indexOf(':');
    if (colonIdx !== -1) {
      const local = key.slice(colonIdx + 1);
      if (!(local in attrs)) attrs[local] = val;
    }
  }
  return attrs;
}

/**
 * Pure TypeScript XML tree parser compatible with both Browser and Node.js.
 */
export function parseXmlTree(xml: string): XmlNode {
  const root: XmlNode = { name: '#root', localName: '#root', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];

  const cleaned = xml
    .replace(/^\uFEFF/, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const tokenRe = /<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(cleaned)) !== null) {
    const current = stack[stack.length - 1];
    if (m[1] !== undefined) {
      current.text += m[1];
    } else if (m[2] !== undefined) {
      const closingName = m[2];
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].name === closingName) {
          stack.length = i;
          break;
        }
      }
    } else if (m[3] !== undefined) {
      const tagName = m[3];
      const colonIdx = tagName.indexOf(':');
      const localName = colonIdx === -1 ? tagName : tagName.slice(colonIdx + 1);
      const attrs = m[4] ? parseAttributes(m[4]) : {};
      const selfClosing = m[5] === '/';
      const node: XmlNode = {
        name: tagName,
        localName,
        attrs,
        children: [],
        text: '',
      };
      current.children.push(node);
      if (!selfClosing) {
        stack.push(node);
      }
    } else if (m[6] !== undefined) {
      current.text += decodeXmlEntities(m[6]);
    }
  }

  return root.children[0] ?? root;
}

export function findChild(node: XmlNode | undefined, localName: string): XmlNode | undefined {
  if (!node) return undefined;
  return node.children.find((c) => c.localName === localName || c.name === localName);
}

export function findChildren(node: XmlNode | undefined, localName: string): XmlNode[] {
  if (!node) return [];
  return node.children.filter((c) => c.localName === localName || c.name === localName);
}

export function findDescendants(node: XmlNode | undefined, localName: string): XmlNode[] {
  if (!node) return [];
  const out: XmlNode[] = [];
  const walk = (n: XmlNode) => {
    for (const ch of n.children) {
      if (ch.localName === localName || ch.name === localName) {
        out.push(ch);
      }
      walk(ch);
    }
  };
  walk(node);
  return out;
}

export function getAllText(node: XmlNode | undefined): string {
  if (!node) return '';
  let out = node.text || '';
  for (const ch of node.children) {
    out += getAllText(ch);
  }
  return out;
}
