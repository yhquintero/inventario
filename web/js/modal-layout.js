/** Keep dialog chrome visible; only its content scrolls. Preserves form nodes/listeners. */
export function pinModalBars(root = document) {
  for (const modal of root.querySelectorAll('.modal')) {
    if (modal.classList.contains('reorder-modal') || modal.classList.contains('pinned-modal')) continue;
    const container = modal.querySelector(':scope > .modal-card') || modal;
    const children = [...container.children];
    const header = children.find(el => el.matches('.modal-h, .card-h, header, h2, .h2'));
    const last = children.at(-1);
    const footer = last !== header && last?.matches('footer, .row, .actions') && last.querySelector('button') ? last : null;
    const body = document.createElement('div'); body.className = 'modal-scroll-body';
    for (const node of [...container.childNodes]) if (node !== header && node !== footer) body.append(node);
    container.append(body);
    if (footer) container.append(footer);
    header?.classList.add('modal-fixed-head'); footer?.classList.add('modal-fixed-foot');
    modal.classList.add('pinned-modal');
    if (container !== modal) container.classList.add('modal-flex-container');
  }
}
