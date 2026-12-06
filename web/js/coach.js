import { can } from './calc.js';

// Contenido editorial: nunca recibe datos de clientes, claves o movimientos.
export const LESSONS = [
  { id: 'pos', title: 'Cobrar una venta', perm: 'MOVEMENT_CREATE', words: 'vender venta cobrar caja', steps: ['Abre Venta rápida y verifica el almacén activo.', 'Busca o escanea el producto y revisa cantidad, precio y existencias.', 'Revisa el medio de pago y el total antes de confirmar. La guía no cobra por ti.'] },
  { id: 'inventory', title: 'Consultar existencias', perm: 'INVENTORY_VIEW', words: 'stock inventario producto existencia', steps: ['Abre Inventario.', 'Selecciona el almacén y busca el producto.', 'Comprueba existencias y filtros antes de decidir una reposición.'] },
  { id: 'cuadre', title: 'Revisar el cuadre diario', perm: 'CUADRE_VIEW', words: 'cuadre cierre efectivo diferencia', steps: ['Abre Cuadre diario y revisa la fecha.', 'Contrasta las ventas, los gastos y el efectivo real.', 'Investiga cualquier diferencia. No ajustes cifras solo para forzar un saldo cero.'] },
  { id: 'finanzas', title: 'Consultar el cockpit financiero', perm: 'REPORTS_FINANCIAL', words: 'finanzas ncif niif onat balance', steps: ['Abre Económico y financiero.', 'Revisa período, moneda y marco contable seleccionado.', 'Contrasta los informes con los documentos fuente. Consulta a tu profesional contable para obligaciones legales.'] },
  { id: 'backup', title: 'Proteger una copia de seguridad', perm: 'BACKUP_MANAGE', words: 'copia respaldo backup restaurar', steps: ['Abre Copias.', 'Genera una copia y conserva la clave de recuperación en un lugar seguro separado.', 'Prueba la restauración en un entorno de ensayo; no sobrescribas producción para comprobarla.'] },
  { id: 'users', title: 'Revisar usuarios y roles', perm: 'USERS_VIEW', words: 'usuario rol permiso acceso', steps: ['Abre Usuarios.', 'Revisa las cuentas y asigna solo los permisos necesarios si tu rol permite editar.', 'Evita cuentas compartidas y activa la verificación en dos pasos disponible.'] },
];
const normalize = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function lessonsFor(role, query = '') {
  if (!role) return [];
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  return LESSONS.filter(l => can(role, l.perm) && words.every(w => normalize(l.title + ' ' + l.words).includes(w)));
}
let host;
export function clearCoach() {
  if (host) { window.speechSynthesis?.cancel(); host.remove(); host = null; }
}
export function mountCoach(role, navigate) {
  clearCoach();
  if (!role) return;
  host = document.createElement('details');
  host.className = 'ng-coach';
  const summary = document.createElement('summary');
  summary.textContent = '✦ Tutor · Ayuda por rol';
  host.append(summary);
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Tutor guiado');
  const intro = document.createElement('p');
  intro.textContent = `Guías para ${role}. Elige una tarea. No realizo operaciones ni uso micrófono.`;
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
    window.speechSynthesis?.cancel();
    lesson.replaceChildren();
    const title = document.createElement('h3'); title.textContent = l.title;
    const list = document.createElement('ol');
    l.steps.forEach(text => { const li = document.createElement('li'); li.textContent = text; list.append(li); });
    const status = document.createElement('p');
    status.textContent = 'Voz opcional: solo voces locales en español; si no están disponibles, usa el texto.';
    lesson.append(title, list,
      button('Mostrar sección →', () => { if (can(role, l.perm)) navigate(l.id); }),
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
  }
  function search() {
    window.speechSynthesis?.cancel(); lesson.replaceChildren(); results.replaceChildren();
    const matches = lessonsFor(role, input.value);
    if (!matches.length) results.textContent = 'No encuentro una guía para esa consulta y tus permisos. Prueba otra palabra o consulta al administrador.';
    matches.forEach(l => results.append(button(l.title, () => show(l))));
  }
  input.addEventListener('input', search);
  host.addEventListener('toggle', () => { if (!host?.open) window.speechSynthesis?.cancel(); });
  host.addEventListener('keydown', e => { if (e.key === 'Escape') { host.open = false; window.speechSynthesis?.cancel(); summary.focus(); } });
  panel.append(intro, label, results, lesson); host.append(panel); document.body.append(host); search();
}
