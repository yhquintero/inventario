import { can, PERMS } from './calc.js';

// Guías editoriales locales: no requieren datos de clientes, claves ni movimientos.
export const LESSONS = [
  { id: 'pos', title: 'Cobrar una venta', perm: 'MOVEMENT_CREATE', words: 'vender venta cobrar caja', steps: ['Abre Venta rápida y verifica el almacén activo.', 'Busca o escanea el producto y revisa cantidad, precio y existencias.', 'Revisa el medio de pago y el total antes de confirmar. La guía no cobra por ti.'] },
  { id: 'inventory', title: 'Consultar existencias', perm: 'INVENTORY_VIEW', words: 'stock inventario producto existencia', steps: ['Abre Inventario.', 'Selecciona el almacén y busca el producto.', 'Comprueba existencias y filtros antes de decidir una reposición.'] },
  { id: 'cuadre', title: 'Revisar el cuadre diario', perm: 'CUADRE_VIEW', words: 'cuadre cierre efectivo diferencia', steps: ['Abre Cuadre diario y revisa la fecha.', 'Contrasta las ventas, los gastos y el efectivo real.', 'Investiga cualquier diferencia. No ajustes cifras solo para forzar un saldo cero.'] },
  { id: 'finanzas', title: 'Consultar el cockpit financiero', perm: 'REPORTS_FINANCIAL', words: 'finanzas ncif niif onat balance', steps: ['Abre Económico y financiero.', 'Revisa período, moneda y marco contable seleccionado.', 'Contrasta los informes con los documentos fuente. Consulta a tu profesional contable para obligaciones legales.'] },
  { id: 'backup', title: 'Proteger una copia de seguridad', perm: 'BACKUP_MANAGE', words: 'copia respaldo backup restaurar', steps: ['Abre Copias.', 'Genera una copia y conserva la clave de recuperación en un lugar seguro separado.', 'Prueba la restauración en un entorno de ensayo; no sobrescribas producción para comprobarla.'] },
  { id: 'customers', title: 'Consultar clientes y fiados', perm: 'CUSTOMER_VIEW', words: 'cliente fiado credito abono deuda', steps: ['Abre Clientes y fiados y busca la cuenta correcta.', 'Revisa el saldo, los vencimientos y los abonos registrados.', 'Antes de modificar o cobrar, confirma el importe y tus permisos.'] },
  { id: 'warehouses', title: 'Revisar un almacén', perm: 'WAREHOUSE_VIEW', words: 'almacen transferencia existencias municipios', steps: ['Abre Almacenes y comprueba el almacén seleccionado.', 'Revisa las existencias y los movimientos disponibles.', 'Para transferencias o ajustes, verifica origen, destino y cantidades antes de confirmar.'] },
  { id: 'operations', title: 'Preparar mantenimiento', perm: 'WAREHOUSE_CLEAR', words: 'mantenimiento aviso operaciones disponibilidad', steps: ['Abre Centro de operaciones y actualiza el centro.', 'Avisa a los usuarios, sincroniza los cambios y revisa dispositivos desconocidos.', 'Activa o finaliza mantenimiento explícitamente. Un aviso programado no cambia el estado.'] },
  { id: 'reset-help', route: 'inventory', title: 'Vaciar datos con seguridad', perm: 'WAREHOUSE_CLEAR', words: 'vaciar borrar limpiar proyecto aprobacion administrador 2fa', steps: ['Coordina a los usuarios, sincroniza y ensaya una copia. El vaciado elimina datos operativos.', 'En Inventario abre Vaciar datos del proyecto y solicita aprobación; otro Administrador aprueba el mismo ID.', 'Comprueba la aprobación, usa tu contraseña y un código 2FA nuevo, escribe VACIAR PROYECTO y espera la confirmación.'] },
  { id: 'settings', title: 'Proteger mi acceso', perm: null, words: 'seguridad contraseña autenticador codigo 2fa sesion', steps: ['Abre Ajustes y busca Seguridad.', 'Activa la verificación en dos pasos cuando esté disponible y guarda los códigos de recuperación en un lugar seguro.', 'Nunca compartas contraseñas ni códigos. Contacta a un Administrador si pierdes el acceso.'] },
  { id: 'users', title: 'Revisar usuarios y roles', perm: 'USERS_VIEW', words: 'usuario rol permiso acceso', steps: ['Abre Usuarios.', 'Revisa las cuentas y asigna solo los permisos necesarios si tu rol permite editar.', 'Evita cuentas compartidas y activa la verificación en dos pasos disponible.'] },
];
const normalize = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function lessonsFor(role, query = '') {
  if (!role || !Object.hasOwn(PERMS, role)) return [];
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  return LESSONS.filter(l => (!l.perm || can(role, l.perm)) && words.every(w => normalize(l.title + ' ' + l.words).includes(w)));
}
export const GUIDE_TARGETS = {
  pos: ['#posWh', '.content [data-add-cart]', '#posPayment'],
  inventory: ['.content .toolbar', '#whSel', '.content table'],
  cuadre: ['#cuadreDate', '#cuadreForm', '#cuadreForm'],
  finanzas: ['#fin-root', '#fin-root', '#fin-root'],
  backup: ['.content', '[data-act="srv-backup"]', '[data-bk-test]'],
  users: ['.content table', '.content table', '[data-nav="settings"]'],
  customers: ['.content', '.content', '.content'],
  warehouses: ['.content', '.content', '.content'],
  operations: ['[data-act="operations-refresh"]', '.content', '[data-act="maintenance-toggle"]'],
  'reset-help': ['.content', '[data-act="project-reset"]', '[data-act="project-reset"]'],
  settings: ['.content', '.content', '.content'],
};
let host, highlighted, pendingGuide, resizeHandler;
let savedSession = { role: null, route: null, open: false, query: '', lesson: null };
const POSITION_KEY = 'novagest.coach.position.v1';
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function readPosition() {
  try {
    const p = JSON.parse(localStorage.getItem(POSITION_KEY));
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) return p;
  } catch {}
  return { x: 1, y: 1 };
}
function savePosition(p) { try { localStorage.setItem(POSITION_KEY, JSON.stringify(p)); } catch {} }

export function stopHighlight() {
  highlighted?.classList.remove('coach-target'); highlighted = null;
}
export function highlightStep(id, step, root = document) {
  stopHighlight();
  const selector = GUIDE_TARGETS[id]?.[step];
  const target = selector ? root.querySelector(selector) : null;
  if (!target || target.closest('[hidden]') || target.disabled) return false;
  target.classList.add('coach-target');
  target.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  highlighted = target;
  return true;
}
export function clearCoach(reset = false) {
  stopHighlight();
  if (reset) { savedSession = { role: null, route: null, open: false, query: '', lesson: null }; pendingGuide = null; }
  if (host) { window.speechSynthesis?.cancel(); if (resizeHandler) window.removeEventListener?.('resize', resizeHandler); resizeHandler = null; host.remove(); host = null; }
}
export function mountCoach(role, navigate, currentRoute = null) {
  clearCoach();
  if (!role) return;
  if (savedSession.role !== role || savedSession.route !== currentRoute) savedSession = { role, route: currentRoute, open: false, query: '', lesson: null };
  host = document.createElement('details');
  host.className = 'ng-coach';
  const ownHost = host;
  const summary = document.createElement('summary');
  summary.setAttribute('aria-label', 'Nova, tutor guiado. Abrir ayuda');
  const avatar = document.createElement('img'); avatar.src = './public/tutor-orbit.svg'; avatar.alt = ''; avatar.width = 48; avatar.height = 48;
  const tip = document.createElement('span'); tip.className = 'coach-tooltip'; tip.setAttribute('aria-hidden', 'true'); tip.textContent = 'Nova · Tutor guiado';
  summary.append(avatar, tip);
  host.append(summary);
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Tutor guiado');
  let position = readPosition();
  function place() {
    if (host !== ownHost) return;
    const edge = 8, size = 58;
    const availableX = Math.max(0, window.innerWidth - size - edge * 2);
    const availableY = Math.max(0, window.innerHeight - size - edge * 2);
    const x = edge + availableX * position.x, y = edge + availableY * position.y;
    host.style.left = `${x}px`; host.style.top = `${y}px`;
    tip.style.left = `${clamp(x + size / 2 - 85, edge, Math.max(edge, window.innerWidth - 178))}px`;
    tip.style.top = `${y >= 44 ? y - 40 : y + size + 8}px`;
    if (host.open) {
      const rect = panel.getBoundingClientRect();
      const panelX = clamp(x + size / 2 - rect.width / 2, edge, Math.max(edge, window.innerWidth - rect.width - edge));
      const below = y + size + 10;
      const panelY = below + rect.height <= window.innerHeight - edge ? below : clamp(y - rect.height - 10, edge, Math.max(edge, window.innerHeight - rect.height - edge));
      panel.style.left = `${panelX}px`; panel.style.top = `${panelY}px`;
    }
  }
  function moveTo(x, y) {
    const edge = 8, size = 58;
    position = { x: clamp((x - edge) / Math.max(1, window.innerWidth - size - edge * 2), 0, 1), y: clamp((y - edge) / Math.max(1, window.innerHeight - size - edge * 2), 0, 1) };
    savePosition(position); place();
  }
  let drag = null, suppressClick = false;
  summary.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const rect = host.getBoundingClientRect();
    drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, moved: false };
    summary.setPointerCapture?.(e.pointerId);
  });
  summary.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) { e.preventDefault(); moveTo(drag.left + dx, drag.top + dy); }
  });
  const endDrag = e => { if (drag && drag.pointer === e.pointerId) { suppressClick = drag.moved; drag = null; } };
  summary.addEventListener('pointerup', endDrag);
  summary.addEventListener('pointercancel', () => { drag = null; suppressClick = false; });
  summary.addEventListener('click', e => { if (suppressClick) { e.preventDefault(); suppressClick = false; } });
  resizeHandler = place; window.addEventListener?.('resize', resizeHandler);
  const intro = document.createElement('p');
  intro.textContent = `Guías disponibles para ${role}. Selecciona una tarea: Nova no ejecuta operaciones ni usa micrófono. No escribas contraseñas ni datos sensibles.`;
  const heading = document.createElement('h2'); heading.textContent = 'Hola, soy Nova';
  const help = document.createElement('p'); help.className = 'coach-hint'; help.textContent = 'Arrastra el icono para moverlo. También puedes elegir una esquina con los botones.';
  const moveControls = document.createElement('div'); moveControls.className = 'coach-move-controls'; moveControls.setAttribute('aria-label', 'Mover el tutor');
  for (const [text, x, y] of [['Arriba izquierda', 0, 0], ['Arriba derecha', 1, 0], ['Abajo izquierda', 0, 1], ['Abajo derecha', 1, 1]]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost small'; b.textContent = text;
    b.onclick = () => { position = {x, y}; savePosition(position); place(); }; moveControls.append(b);
  }
  const moveOptions = document.createElement('details'); const moveSummary = document.createElement('summary'); moveSummary.textContent = 'Mover Nova'; moveOptions.append(moveSummary, help, moveControls);
  const label = document.createElement('label');
  label.textContent = '¿Qué necesitas hacer?';
  const input = document.createElement('input');
  input.type = 'search'; input.placeholder = 'Venta, stock, cuadre…'; input.maxLength = 100;
  label.append(input);
  const results = document.createElement('div');
  const lesson = document.createElement('div');
  lesson.setAttribute('aria-live', 'polite');
  const button = (text, action) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = text; b.onclick = action; return b;
  };
  function show(l) {
    savedSession.lesson = l.id;
    stopHighlight();
    window.speechSynthesis?.cancel();
    lesson.replaceChildren();
    const title = document.createElement('h3'); title.textContent = l.title;
    const list = document.createElement('ol');
    l.steps.forEach(text => { const li = document.createElement('li'); li.textContent = text; list.append(li); });
    const guided = document.createElement('div');
    const guideStatus = document.createElement('p'); guideStatus.setAttribute('role', 'status');
    let step = 0;
    function point(index) {
      if (l.perm && !can(role, l.perm)) return;
      step = Math.max(0, Math.min(l.steps.length - 1, index));
      if (currentRoute !== (l.route || l.id)) { pendingGuide = {id:l.id, step}; navigate(l.route || l.id); return; }
      const found = highlightStep(l.id, step);
      guideStatus.textContent = `Paso ${step + 1} de ${l.steps.length}: ${l.steps[step]}${found ? '' : ' El elemento no está disponible; sigue la explicación escrita.'}`;
    }
    guided.append(button('Señalar paso', () => point(step)), button('Anterior', () => point(step - 1)), button('Siguiente', () => point(step + 1)), button('Pausar guía', () => { stopHighlight(); window.speechSynthesis?.cancel(); guideStatus.textContent = 'Guía pausada. No se realizó ninguna operación.'; }), guideStatus);
    const status = document.createElement('p');
    status.textContent = 'Voz opcional: solo voces locales en español; si no están disponibles, usa el texto.';
    lesson.append(title, list, guided,
      button('Mostrar sección →', () => { if (!l.perm || can(role, l.perm)) { pendingGuide = { id: l.id, step: 0 }; navigate(l.route || l.id); } }),
      button('Escuchar', () => {
        const synth = window.speechSynthesis;
        const voice = synth?.getVoices().find(v => v.localService && /^es(?:-|$)/i.test(v.lang));
        if (!voice || !window.SpeechSynthesisUtterance) { status.textContent = 'No hay voz local en español disponible. Puedes seguir los pasos escritos.'; return; }
        synth.cancel();
        const speech = new SpeechSynthesisUtterance(l.title + '. ' + l.steps.join(' '));
        speech.voice = voice; speech.lang = voice.lang; speech.rate = 0.95;
        speech.onerror = () => { status.textContent = 'No se pudo reproducir la voz. Sigue la guía escrita.'; };
        synth.speak(speech);
      }), button('Detener voz', () => window.speechSynthesis?.cancel()), status);
    if (window.requestAnimationFrame) window.requestAnimationFrame(place);
    if (pendingGuide?.id === l.id && currentRoute === (l.route || l.id)) { const requested = pendingGuide.step; pendingGuide = null; point(requested); }
  }
  function search() {
    savedSession.query = input.value; savedSession.lesson = null;
    stopHighlight();
    window.speechSynthesis?.cancel(); lesson.replaceChildren(); results.replaceChildren();
    const matches = lessonsFor(role, input.value);
    if (!matches.length) results.textContent = 'No encuentro una guía para esa consulta y tus permisos. Prueba otra palabra o consulta al administrador.';
    matches.forEach(l => results.append(button(l.title, () => show(l))));
    if (window.requestAnimationFrame) window.requestAnimationFrame(place);
  }
  input.addEventListener('input', search);
  host.addEventListener('toggle', e => { if (!host || e.target !== host) return; savedSession.open = host.open; if (!host.open) { window.speechSynthesis?.cancel(); stopHighlight(); } else if (window.requestAnimationFrame) window.requestAnimationFrame(place); else place(); });
  moveOptions.addEventListener('toggle', () => { if (window.requestAnimationFrame) window.requestAnimationFrame(place); });
  host.addEventListener('keydown', e => { if (e.key === 'Escape') { host.open = false; stopHighlight(); window.speechSynthesis?.cancel(); summary.focus(); } });
  panel.append(heading, intro, moveOptions, label, results, lesson); host.append(panel); document.body.append(host);
  const previousLesson = savedSession.lesson;
  input.value = savedSession.query; search();
  host.open = savedSession.open;
  if (previousLesson) { const previous = lessonsFor(role).find(l => l.id === previousLesson); if (previous) show(previous); }
  const pending = lessonsFor(role).find(l => l.id === pendingGuide?.id);
  if (pending && currentRoute === (pending.route || pending.id)) { host.open = true; show(pending); }
  else pendingGuide = null;
  place();
}
