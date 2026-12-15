// DC reuses sticker grids by page and tab position. Adding a pack to the
// front changes the pack at that position without changing its cache key.
export function watchStickerPacks() {
  let picker;
  const observer = new MutationObserver(sync);
  const watch = () => observer.observe(picker, { childList:true, subtree:true });

  function sync() {
    if (!picker.isConnected || picker.closest('.note-editable,.write_div')) return;
    const tab = picker.querySelector('.dccon_tab_btnbox:not(.folder) .tab_btnlist > li.li_pack.on');
    const selected = tab?.querySelector('button.dccon_btn')?.getAttribute('package_idx');
    if (!selected) return;
    const index = [...tab.parentElement.querySelectorAll(':scope > li.li_pack')].indexOf(tab);
    const grid = [...picker.querySelectorAll('.dcconlist > ul.dccon_list')].find(el =>
      el.getClientRects().length && [...el.classList].some(name => /^page_\d+_index_\d+$/.test(name) && name.endsWith('_index_' + index)));
    const rendered = grid?.querySelector('button.img_dccon')?.getAttribute('package_idx');
    if (!rendered || rendered === selected) return;

    // Let DC rebuild just this stale grid from the current pack. Its tab
    // handler runs synchronously and replaces the tabs, so don't re-enter.
    observer.disconnect();
    try {
      grid.remove();
      tab.click();
    } finally { watch(); }
  }

  function attach() {
    const node = document.getElementById('div_con');
    if (!node || node === picker) return;
    observer.disconnect();
    picker = node;
    watch();
    sync();
  }
  // The comment form can replace the picker when replies are reloaded.
  const onOpen = event => {
    if (event.target.closest?.('.tx_dccon,#div_con .tab_btnlist')) attach();
  };
  attach();
  document.addEventListener('click', onOpen, true);
  return () => {
    observer.disconnect();
    document.removeEventListener('click', onOpen, true);
  };
}
