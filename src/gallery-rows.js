import { postURL, thumbnailURL } from './reading.js';

// Build only the small set of elements needed for a gallery row. Never
// transplant the fetched DOM, its event attributes, forms or scripts.
const tags = new Set(['tr', 'td', 'li', 'p', 'div', 'span', 'em', 'strong', 'b', 'i', 'a', 'img', 'br', 'mark']);
const attributes = ['class', 'title', 'data-no', 'data-type', 'data-nick', 'data-uid', 'data-ip', 'data-loc'];

function copyNode(node, post, list) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
  if (!tags.has(node.localName)) return;
  const copy = document.createElement(node.localName);
  for (const key of attributes) {
    if (node.hasAttribute(key)) copy.setAttribute(key, node.getAttribute(key));
  }
  if (node.localName === 'a') {
    if (node.matches('.writer_nikcon')) {
      const id = node.closest('.gall_writer')?.dataset.uid;
      if (/^[\w-]+$/.test(id || '')) {
        copy.href = 'https://gallog.dcinside.com/' + id;
        copy.target = '_blank';
        copy.rel = 'noopener';
      }
    } else {
      const href = URL.parse(node.getAttribute('href'), list);
      if (!href || postURL(href.href) !== post.url || href.username || href.password) return;
      copy.href = href.href;
      if (node.hasAttribute('view-msg')) copy.setAttribute('view-msg', '');
    }
  }
  if (node.localName === 'img') {
    const src = thumbnailURL(node.getAttribute('src'), list);
    if (!src) return;
    copy.alt = node.alt;
    if (node.width) copy.width = node.width;
    if (node.height) copy.height = node.height;
    copy.src = src;
  }
  for (const child of node.childNodes) {
    const part = copyNode(child, post, list);
    if (part) copy.append(part);
  }
  return copy;
}

export function galleryRows(posts, list) {
  const url = new URL(list);
  const search = url.hostname === 'search.dcinside.com';
  const rows = new Map();
  for (const post of posts) {
    const address = new URL(post.url);
    if (rows.has(post.url) || (!search && (address.searchParams.get('id') !== url.searchParams.get('id') ||
        address.pathname !== url.pathname.replace(/lists\/?$/, 'view/')))) continue;
    const row = copyNode(post.row, post, list);
    if (row?.querySelector(search ? 'a.tit_txt[href]' : '.gall_tit a[href]:not(.reply_numbox)')) rows.set(post.url, row);
  }
  if (!rows.size) throw new Error('Missing gallery rows');
  return rows;
}

// Leave survey, ad and other non-post nodes in their original slots.
// Reuse the writer cell for existing posts, including native menus/memos.
export function replaceRows(container, current, rows) {
  const slots = [];
  for (const post of current) {
    if (post.row.parentElement !== container) continue;
    const next = rows.get(post.url);
    const writer = post.row.querySelector('.gall_writer');
    const fresh = next?.querySelector('.gall_writer');
    if (writer && fresh && writer.dataset.uid === fresh.dataset.uid && writer.dataset.nick === fresh.dataset.nick) {
      fresh.replaceWith(writer);
    }
    const slot = document.createComment('dc-post');
    post.row.replaceWith(slot);
    slots.push(slot);
  }
  const incoming = [...rows.values()];
  if (!slots.length) container.append(...incoming);
  slots.forEach((slot, index) => {
    if (index === slots.length - 1) slot.replaceWith(...incoming.slice(index));
    else if (incoming[index]) slot.replaceWith(incoming[index]);
    else slot.remove();
  });
}
