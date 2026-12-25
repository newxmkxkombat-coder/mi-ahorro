// JavaScript: aquí están las CUENTAS y lo que pasa al tocar los botones.
const CLAVE = 'miAhorro';
let datos = leer();
let pantalla = 'ahorro';

// --- Guardar y leer en el celular (localStorage) ---
function leer(){ try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } }
function grabar(){
  datos.cambiado = Date.now();
  guardarAqui();
  dibujar();
  subir();
}
function guardarAqui(){
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); }
  catch { alert('No se pudo guardar en este celular.'); }
}

// --- Ayudas ---
const plata = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-CO');
const texto = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const numero = s => Number(String(s).replace(/\D/g, ''));       // "20.000" -> 20000
const fecha = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const hoy = () => fecha(new Date());
const redondear = n => Math.ceil(n / 1000) * 1000;             // siempre hacia arriba, de mil en mil

// Cuenta los días de lunes a sábado entre dos fechas (incluidas)
function diasHabiles(desde, hasta){
  let d = new Date(desde + 'T12:00'), n = 0;
  while (fecha(d) <= hasta){ if (d.getDay() !== 0) n++; d.setDate(d.getDate()+1); }
  return n;
}
// Fecha en la que se completan 26 días de lunes a sábado
function fechaSugerida(){
  let d = new Date(), n = 0;
  while (true){ if (d.getDay() !== 0) n++; if (n === 26) return fecha(d); d.setDate(d.getDate()+1); }
}

// --- Los pagos son de cada mes: tú solo escribes el DÍA y aquí se arma la fecha ---
const diaDe = d => d.dia || (d.fecha ? Number(d.fecha.slice(8)) : '');
// Ese día en el mes pedido (si el mes no tiene 31, usa el último día)
const enMes = (a, m, dia) => fecha(new Date(a, m, Math.min(dia, new Date(a, m+1, 0).getDate())));
// Ahorras hoy para pagar el MES QUE VIENE: el día que escribas va al mismo mes de las otras deudas
function fechaDelMes(dia){
  const veces = {};
  (datos?.deudas || []).forEach(d => { const m = (d.fecha || '').slice(0,7); if (m >= hoy().slice(0,7)) veces[m] = (veces[m] || 0) + 1; });
  const comun = Object.keys(veces).sort((a, b) => veces[b] - veces[a])[0];
  const h = new Date();
  if (!comun) return enMes(h.getFullYear(), h.getMonth()+1, dia);
  const [a, m] = comun.split('-').map(Number);
  return enMes(a, m-1, dia);
}
function mesSiguiente(d){
  const [a, m] = d.fecha.split('-').map(Number);
  d.dia = diaDe(d);
  d.fecha = enMes(a, m, d.dia);          // m ya apunta al mes que sigue
}

// --- El plazo es automático: el último día de pago de las deudas que faltan ---
function plazo(){
  const fechas = datos.deudas.filter(d => !d.pagada && d.fecha).map(d => d.fecha).sort();
  return fechas.length ? fechas[fechas.length - 1] : datos.hasta;
}
// Los pagos se repiten cada mes: una deuda pagada cuyo día ya pasó vuelve a quedar por pagar en el mes siguiente
function avanzarMeses(){
  let cambio = false;
  datos.deudas.forEach(d => {
    while (d.pagada && d.fecha && d.fecha < hoy()){
      if (!d.externa) datos.ahorros.push({ f: hoy(), v: -d.v, pago: true, oculto: true });   // esa plata ya se gastó en pagarla
      mesSiguiente(d); d.pagada = false; d.externa = false; cambio = true;
    }
  });
  if (cambio){ datos.cambiado = Date.now(); guardarAqui(); subir(); }
}

// --- Deudas que vienen cargadas la PRIMERA vez (después se editan en Ajustes) ---
if (!datos){
  const lista = [['Tarjeta de crédito',85000],['Sisecrédito',265000],['Clóset',124000],['Crédito banco',255000],
    ['Servicios',150000],['Internet hogar',135000],['Plan celular',47000],['Gimnasio',72000],['Bracket',60000]];
  datos = { hasta: fechaSugerida(), ahorros: [],
    deudas: lista.map(([n, v]) => ({ n, v, fecha: '', pagada: false, externa: false })) };
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch {}
}

// Pone los puntos de mil mientras escribes, sin que se mueva el cursor
function ponerPuntos(campo){
  const digitosAntes = campo.value.slice(0, campo.selectionStart).replace(/\D/g, '').length;
  const n = numero(campo.value);
  campo.value = n ? n.toLocaleString('es-CO') : '';
  let pos = 0, vistos = 0;
  while (pos < campo.value.length && vistos < digitosAntes){ if (/\d/.test(campo.value[pos])) vistos++; pos++; }
  campo.setSelectionRange(pos, pos);
}

// --- LAS CUENTAS ---
function cuentas(){
  const suma = lista => lista.reduce((t, x) => t + x.v, 0);
  const total    = suma(datos.deudas);
  const externo  = suma(datos.deudas.filter(d => d.pagada && d.externa)); // pagado con otra plata
  const pagado   = suma(datos.deudas.filter(d => d.pagada && !d.externa));
  const meta     = total - externo;
  const juntado  = suma(datos.ahorros);
  const deHoy    = suma(datos.ahorros.filter(a => a.f === hoy() && !a.sobrante && !a.pago));
  const falta    = Math.max(meta - juntado, 0);
  const quedan   = diasHabiles(hoy(), plazo());              // incluye hoy
  const esDomingo = new Date().getDay() === 0;
  // Cuota de hoy: lo que faltaba al empezar el día, repartido en los días que quedan
  let cuota = esDomingo ? 0 : redondear(Math.max(meta - (juntado - deHoy), 0) / Math.max(quedan, 1));
  const despues = esDomingo ? quedan : quedan - 1;              // días después de hoy
  let siguiente = redondear(falta / Math.max(despues, 1));
  // Si un pago vence antes, la cuota sube para alcanzar a pagarlo
  let urgente = null, acumulado = 0;
  const porPagar = datos.deudas.filter(d => !d.pagada && d.fecha).sort((a,b) => a.fecha.localeCompare(b.fecha));
  const manana = new Date(); manana.setDate(manana.getDate() + 1);
  for (const d of porPagar){
    acumulado += d.v;
    const dias = diasHabiles(hoy(), d.fecha);
    const hoyPide = esDomingo ? 0 : redondear(Math.max(acumulado - (juntado - deHoy - pagado), 0) / Math.max(dias, 1));
    if (hoyPide > cuota){ cuota = hoyPide; urgente = d; }
    siguiente = Math.max(siguiente, redondear(Math.max(acumulado - (juntado - pagado), 0) / Math.max(diasHabiles(fecha(manana), d.fecha), 1)));
  }
  return { urgente, total, meta, juntado, deHoy, falta, quedan, cuota, siguiente, pagado, mano: juntado - pagado,
           pct: meta ? Math.min(Math.round(juntado * 100 / meta), 100) : 100 };
}

// --- Fecha estimada: ¿cuándo terminas si sigues guardando así? ---
function estimado(c){
  if (!c.falta) return null;                                    // ya cumpliste
  const mios = datos.ahorros.filter(a => !a.sobrante && !a.pago);          // lo sobrante de otro mes no cuenta como ritmo
  if (!mios.length) return { sinDatos: true };
  const inicio = mios.map(a => a.f).sort()[0];
  const guardoHoy = mios.some(a => a.f === hoy());
  const d = new Date(); if (!guardoHoy) d.setDate(d.getDate() - 1);
  // Promedio por día de trabajo (lunes a sábado), desde tu primer ahorro
  const ritmo = mios.reduce((t, a) => t + a.v, 0) / Math.max(diasHabiles(inicio, fecha(d)), 1);
  let faltan = Math.ceil(c.falta / ritmo);
  if (faltan > 1000) return { sinDatos: true };                 // muy poco guardado para calcular
  const fin = new Date(); if (guardoHoy) fin.setDate(fin.getDate() + 1);
  while (true){ if (fin.getDay() !== 0 && --faltan === 0) break; fin.setDate(fin.getDate() + 1); }
  return { dia: fecha(fin) };
}
function textoEstimado(c){
  const e = estimado(c);
  if (!e) return '';
  if (e.sinDatos) return '<p class="estimado gris">Guarda un poco más para calcular cuándo terminas.</p>';
  const cuando = new Date(e.dia + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long',
    ...(new Date(e.dia) - new Date(hoy()) > 300 * 864e5 && { year: 'numeric' }) });   // el año solo si es muy lejos
  const [clase, frase] = e.dia < plazo() ? ['bien', 'Vas adelantado']
    : e.dia === plazo() ? ['bien', 'Vas a tiempo'] : ['mal', 'Vas atrasado'];
  return `<p class="estimado">A este ritmo terminas el <b>${cuando}</b><br><span class="${clase}">${frase}</span></p>`;
}

// --- La semana: un cuadrito por día (lunes a sábado), verde si guardaste ---
const NOMBRES = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const diaNombre = f => NOMBRES[new Date(f + 'T12:00').getDay()];
function semana(){
  const h = new Date(); h.setHours(12);
  const lunes = new Date(h); lunes.setDate(h.getDate() - ((h.getDay() + 6) % 7));  // el domingo sigue mostrando la semana que acaba de terminar
  const letras = 'LMXJVS', hoyF = hoy();
  return '<div class="sem">' + letras.split('').map((l, i) => {
    const d = new Date(lunes); d.setDate(lunes.getDate() + i); const f = fecha(d);
    const guardo = datos.ahorros.some(a => a.f === f && !a.sobrante && !a.pago);
    const clase = guardo ? 'si' : f > hoyF ? 'fut' : 'no';
    const est = guardo ? 'guardaste' : f > hoyF ? 'todavía no llega' : 'sin guardar';
    return `<div class="${clase}${f === hoyF ? ' hoyd' : ''}" aria-label="${NOMBRES[d.getDay()]} ${d.getDate()}: ${est}">${l}<small>${d.getDate()}</small></div>`;
  }).join('') + '</div>';
}

// --- Acciones ---
function guardar(valor){
  if (!valor) return alert('Escribe cuánto guardaste.');
  datos.ahorros.push({ f: hoy(), v: valor });   // la fecha se pone sola
  grabar();
}
// El botón grande cambia según lo que escribas
function textoBoton(escrito, cuota){
  if (numero(escrito)) return 'Guardar ' + plata(numero(escrito));
  return cuota ? '+ Guardé ' + plata(cuota) : 'Guardar';
}
function cambiarBoton(){
  const b = document.getElementById('btnGuardar');
  b.textContent = textoBoton(document.getElementById('otra').value, Number(b.dataset.cuota));
}
function guardarBoton(){
  const escrito = document.getElementById('otra').value;
  const cuota = Number(document.getElementById('btnGuardar').dataset.cuota);
  guardar(escrito.trim() ? numero(escrito) : cuota);
}
// Seleccionar y borrar varios ahorros a la vez
const marcados = () => [...document.querySelectorAll('.sel:checked')].map(c => Number(c.value));
function marcarTodos(si){
  document.querySelectorAll('.sel').forEach(c => c.checked = si);
  contarMarcados();
}
function contarMarcados(){
  const n = marcados().length, b = document.getElementById('btnBorrar');
  b.hidden = !n;
  b.textContent = 'Quitar de la lista (' + n + ')';
  document.getElementById('todos').checked = n === document.querySelectorAll('.sel').length;
}
// Limpiar la lista: se ocultan los renglones, pero la plata SIGUE contando
function borrarMarcados(){
  const quitar = new Set(marcados());
  if (!quitar.size || !confirm('¿Quitar ' + quitar.size + ' registro(s) de la lista? La plata sigue contando en tu ahorro.')) return;
  datos.ahorros.forEach((a, i) => { if (quitar.has(i)) a.oculto = true; });
  grabar();
}
function editarAhorro(i){
  const r = prompt('Corrige el valor (escribe 0 para borrarlo):', datos.ahorros[i].v);
  if (r === null || !r.trim()) return;
  if (numero(r)) datos.ahorros[i].v = numero(r); else datos.ahorros.splice(i,1);
  grabar();
}
function tocarDeuda(i){
  const d = datos.deudas[i];
  if (d.pagada){
    if (!confirm('¿Desmarcar ' + d.n + '?')) return;
    d.pagada = false; d.externa = false;
  } else if (cuentas().mano >= d.v){
    d.pagada = true;
  } else {
    if (!confirm('Con lo anotado no te alcanza. ¿La pagaste con otra plata?')) return;
    d.pagada = true; d.externa = true;
  }
  grabar();
}
// Cada deuda es una línea cerrada (nombre y valor); al tocarla se abre para editar
function filaDeuda(d = {}, i = '', abierta = false){
  return `<details class="deuda" data-i="${i}" ${abierta ? 'open' : ''}>
    <summary><span class="rn">${texto(d.n || 'Deuda nueva')}</span><span class="rv">${d.v ? plata(d.v) : ''}${diaDe(d) ? ' · día ' + diaDe(d) : ''}</span></summary>
    <div class="campos">
      <label>Nombre <input class="n" placeholder="Ej: Internet" value="${texto(d.n || '')}" oninput="resumen(this)"></label>
      <label>Valor <input class="v" inputmode="numeric" placeholder="Ej: 135.000" value="${d.v ? d.v.toLocaleString('es-CO') : ''}" oninput="ponerPuntos(this); resumen(this)"></label>
      <label>Día de pago de cada mes <input class="f" inputmode="numeric" maxlength="2" placeholder="Ej: 15" value="${texto(diaDe(d))}" oninput="this.value = this.value.replace(/\\D/g, ''); resumen(this)"></label>
      <button onclick="this.closest('.deuda').remove()">Quitar esta deuda</button>
    </div></details>`;
}
// Mantiene al día la línea cerrada mientras escribes
function resumen(campo){
  const f = campo.closest('.deuda'), v = numero(f.querySelector('.v').value), dia = f.querySelector('.f').value;
  f.querySelector('.rn').textContent = f.querySelector('.n').value.trim() || 'Deuda nueva';
  f.querySelector('.rv').textContent = (v ? plata(v) : '') + (dia ? ' · día ' + dia : '');
}
function otraDeuda(){ document.getElementById('grupoDeudas').open = true; document.getElementById('lista').insertAdjacentHTML('beforeend', filaDeuda({}, '', true)); }
function guardarAjustes(){
  const deudas = [];
  for (const fila of document.querySelectorAll('.deuda')){
    const n = fila.querySelector('.n').value.trim();
    const v = numero(fila.querySelector('.v').value);
    if (!n && !v) continue;
    if (!n || !v) return alert('A una deuda le falta el nombre o el valor.');
    const antes = fila.dataset.i !== '' ? datos.deudas[fila.dataset.i] : null;   // conserva lo ya pagado
    const dia = numero(fila.querySelector('.f').value);
    if (dia > 31) return alert('El día de pago va del 1 al 31.');
    // Si no cambiaste el día, se deja la fecha que ya tenía (por si está vencida)
    const cuando = !dia ? '' : antes && diaDe(antes) === dia && antes.fecha ? antes.fecha : fechaDelMes(dia);
    deudas.push({ n, v, dia: dia || '', fecha: cuando, pagada: !!antes?.pagada, externa: !!antes?.externa });
  }
  if (!deudas.length) return alert('Escribe al menos una deuda.');
  datos = { deudas, hasta: datos ? datos.hasta : fechaSugerida(), ahorros: datos ? datos.ahorros : [] };
  pantalla = 'ahorro';
  grabar();
}
// Borra historial y dinero juntado. Las deudas (nombres y valores) se quedan, sin marcar.
function deCero(){
  if (!confirm('Se borra TODO el historial y el dinero juntado, y las deudas quedan sin pagar. Tus deudas no se borran. ¿Empezar de cero?')) return;
  datos.deudas.forEach(d => {
    if (d.fecha && (d.pagada || d.fecha < hoy())) mesSiguiente(d);   // lo pagado o vencido pasa al mes siguiente
    d.pagada = false; d.externa = false;
  });
  datos.ahorros = [];
  datos.hasta = fechaSugerida();
  pantalla = 'ahorro';
  grabar();
}
function mesNuevo(){
  if (!confirm('Se quitan las marcas de pagado y el historial. Lo que tienes en la mano pasa al mes nuevo. ¿Seguir?')) return;
  const sobra = Math.max(cuentas().mano, 0);
  datos.deudas.forEach(d => {
    d.pagada = false; d.externa = false;
    if (d.fecha) mesSiguiente(d);   // mismo día, un mes después
  });
  datos.ahorros = sobra ? [{ f: hoy(), v: sobra, sobrante: true }] : [];
  datos.hasta = fechaSugerida();
  grabar();
}
async function copiarRespaldo(){
  const caja = document.getElementById('respaldo');
  caja.value = JSON.stringify(datos);
  try { await navigator.clipboard.writeText(caja.value); alert('Copiado. Pégalo en tu WhatsApp o en una nota.'); }
  catch { caja.select(); alert('Mantén presionado el texto y cópialo.'); }
}
// Revisa que una copia tenga la forma correcta antes de usarla
function valido(d){
  return d && Array.isArray(d.deudas) && Array.isArray(d.ahorros) && typeof d.hasta === 'string'
    && d.deudas.every(x => typeof x.n === 'string' && Number.isFinite(x.v))
    && d.ahorros.every(x => typeof x.f === 'string' && Number.isFinite(x.v));
}
function restaurar(){
  try {
    const d = JSON.parse(document.getElementById('respaldo').value);
    if (!valido(d)) throw 0;
    datos = d; pantalla = 'ahorro'; grabar();
  } catch { alert('Ese respaldo no es válido.'); }
}

// --- COPIA EN GITHUB ---
// La llave se queda SOLO en este celular: nunca va en el código ni en el respaldo.
const ARCHIVO = 'https://api.github.com/repos/newxmkxkombat-coder/mi-ahorro/contents/datos.json';
const RAMA = 'datos';   // rama aparte: guardar datos no vuelve a publicar la app
const leerDato = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const ponerDato = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let estadoNube = '', subiendo = false, otraVez = false, conflicto = null;

function avisar(t){
  estadoNube = t;
  const e = document.getElementById('nube');
  if (e) e.textContent = textoNube();
}
function textoNube(){
  if (!leerDato('miAhorroLlave')) return '☁ Sin copia en la nube';
  if (estadoNube) return estadoNube;
  return String(datos.cambiado || 0) === leerDato('miAhorroSubido') ? '☁ Guardado en la nube ✓' : '☁ Pendiente de subir';
}
function pedir(llave, url, opciones = {}){
  return fetch(url, { cache: 'no-store', ...opciones,
    headers: { Authorization: 'Bearer ' + llave, Accept: 'application/vnd.github+json' } });
}
const aBase64 = t => btoa(Array.from(new TextEncoder().encode(t), b => String.fromCharCode(b)).join(''));
const deBase64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));

// Lee la copia que está en GitHub (null si todavía no hay ninguna)
async function bajar(llave){
  const r = await pedir(llave, ARCHIVO + '?ref=' + RAMA);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status);
  const j = await r.json();
  return { sha: j.sha, datos: JSON.parse(deBase64(j.content)) };
}
async function escribir(llave, sha){
  const copia = JSON.stringify(datos, null, 1), marca = String(datos.cambiado || 0);
  const r = await pedir(llave, ARCHIVO, { method: 'PUT',
    body: JSON.stringify({ message: 'Copia de mis datos', branch: RAMA, content: aBase64(copia), ...(sha && { sha }) }) });
  if (!r.ok) throw new Error(r.status);
  ponerDato('miAhorroSubido', marca);
}
const explicar = e => ['401','403','404'].includes(e.message)
  ? '❗ La llave no sirve o le falta permiso' : '☁ Pendiente de subir (se intenta luego)';

async function subir(forzar){
  const llave = leerDato('miAhorroLlave');
  if (!llave) return;
  if (subiendo){ otraVez = true; return; }
  if (!forzar && String(datos.cambiado || 0) === leerDato('miAhorroSubido')) return;
  subiendo = true; avisar('☁ Subiendo…');
  try {
    const nube = await bajar(llave);
    // Si otro aparato cambió la copia, no la pisamos sin preguntar
    if (!forzar && nube && String(nube.datos.cambiado || 0) !== leerDato('miAhorroSubido')){
      conflicto = nube.datos;
      avisar('❗ La nube tiene otros datos');
      otraVez = false;
      if (pantalla === 'ahorro') dibujar();
    } else {
      await escribir(llave, nube?.sha);
      avisar('');
    }
  } catch (e) { avisar(explicar(e)); otraVez = false; }
  subiendo = false;
  if (otraVez){ otraVez = false; subir(); }
}
// Resumen de una copia, para comparar celular y nube
function resumenCopia(d){
  const ah = d.ahorros.filter(a => !a.sobrante && !a.pago), total = ah.reduce((t, a) => t + a.v, 0);
  const cuando = d.cambiado ? new Date(d.cambiado).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'sin fecha';
  return `${ah.length} ahorros, ${plata(total)} · cambiada ${cuando}`;
}
// Cuadro que aparece cuando el celular y la nube no coinciden: tú eliges cuál queda
function avisoNube(){
  if (!conflicto || !datos) return '';
  const nubeNueva = (conflicto.cambiado || 0) > (datos.cambiado || 0);
  return `<div class="alerta"><b>❗ Este celular y la nube tienen datos distintos</b>
    <p>Este celular: ${resumenCopia(datos)}${nubeNueva ? '' : ' <b>(la más reciente)</b>'}</p>
    <p>La nube: ${resumenCopia(conflicto)}${nubeNueva ? ' <b>(la más reciente)</b>' : ''}</p>
    <p class="gris">Elige cuál conservar. La otra se reemplaza.</p>
    <button onclick="conflicto = null; subir(true); dibujar()">Quedarme con este celular</button>
    <button onclick="usarCopia(conflicto)">Quedarme con la nube</button></div>`;
}
function usarCopia(d){
  conflicto = null;
  datos = d;
  guardarAqui();
  ponerDato('miAhorroSubido', String(d.cambiado || 0));
  estadoNube = ''; pantalla = 'ahorro'; dibujar();
}
async function conectar(){
  const llave = document.getElementById('llave').value.trim();
  if (!llave) return alert('Pega primero la llave.');
  try {
    const nube = await bajar(llave);
    if (nube && valido(nube.datos)){
      if (confirm('Ya hay una copia en GitHub. ¿Traerla a este celular?')){
        ponerDato('miAhorroLlave', llave);
        return usarCopia(nube.datos);
      }
      if (!confirm('¿Entonces reemplazo la copia de GitHub con los datos de este celular?')) return;
    }
    datos.cambiado = datos.cambiado || Date.now();
    guardarAqui();
    await escribir(llave, nube?.sha);      // si la llave no puede escribir, falla aquí
    ponerDato('miAhorroLlave', llave);
    estadoNube = ''; pantalla = 'ahorro'; dibujar();
    alert('¡Listo! Tus datos ya están en GitHub.');
  } catch (e) {
    alert(['401','403','404'].includes(e.message)
      ? 'La llave no funcionó. Revisa que sea de mi-ahorro y con Contents en Read and write.'
      : 'No pude conectar. Revisa el internet e intenta otra vez.');
  }
}
async function recuperar(){
  try {
    const nube = await bajar(leerDato('miAhorroLlave'));
    if (!nube || !valido(nube.datos)) return alert('No hay una copia válida en GitHub.');
    if (confirm('Se reemplaza lo de este celular por la copia de GitHub. ¿Seguir?')) usarCopia(nube.datos);
  } catch { alert('No pude traer la copia. Revisa el internet y la llave.'); }
}
function quitarLlave(){
  if (!confirm('¿Quitar la llave de este celular?')) return;
  ponerDato('miAhorroLlave', ''); ponerDato('miAhorroSubido', ''); estadoNube = ''; dibujar();
}
function seccionNube(){
  return `<p class="gris" id="nube">${textoNube()}</p>` + (leerDato('miAhorroLlave')
    ? `<button onclick="recuperar()">Recuperar desde GitHub</button>
       <button onclick="confirm('¿Reemplazar la copia de GitHub con los datos de este celular?') && subir(true)">Subir lo de este celular</button>
       <button onclick="quitarLlave()">Quitar llave</button>`
    : `<input id="llave" type="password" autocomplete="off" placeholder="Pega aquí tu llave (github_pat_…)">
       <button class="principal" onclick="conectar()">Conectar</button>`);
}

// --- DIBUJAR las pantallas ---
const dia = f => f.split('-').reverse().join('/');
const caja = (titulo, valor) => `<div class="caja"><span>${titulo}</span><b>${valor}</b></div>`;

// Orden: sin pagar primero, por fecha más cercana; sin fecha después; pagadas al final
function ordenadas(){
  const clave = d => (d.pagada ? '1' : '0') + (d.fecha || '9999-99-99');
  return datos.deudas.map((d, i) => [d, i]).sort((a, b) => clave(a[0]).localeCompare(clave(b[0])));
}

const pantallas = {
  ahorro(){
    const c = cuentas();
    const faltaHoy = Math.max(c.cuota - c.deHoy, 0);
    const aviso = !c.falta ? '¡Meta cumplida!'
      : !c.quedan ? 'Ya pasó el último día de pago. Revisa los días en Ajustes.'
      : !c.cuota ? 'Hoy es domingo, no hay cuota.'
      : faltaHoy ? 'Hoy te falta guardar ' + plata(faltaHoy)
      : '✓ Cumpliste la cuota de hoy';
    return `<h1>Mi meta: ${plata(c.meta)}</h1>
      <p class="gris" id="nube">${textoNube()}</p>
      ${avisoNube()}
      ${semana()}
      <div class="anillo" style="background:conic-gradient(var(--acento) ${c.pct}%,var(--borde) 0)"><div class="centro"><b>${c.pct}%</b><strong>${plata(c.juntado)}</strong><span class="gris">juntado</span></div></div>
      ${textoEstimado(c)}
      <p>${aviso}</p>
      <div class="cajas">${caja('Te falta', plata(c.falta))}${caja('Cuota de hoy', plata(c.cuota))}${caja('Mañana te tocaría', plata(c.siguiente))}${caja('Días que quedan', c.quedan)}</div>
      ${c.urgente ? `<p class="gris">La cuota subió para alcanzar a pagar ${texto(c.urgente.n)} el ${dia(c.urgente.fecha)}.</p>` : ''}
      <input id="otra" inputmode="numeric" placeholder="¿Guardaste otra cantidad? Escríbela" oninput="ponerPuntos(this); cambiarBoton()">
      <button id="btnGuardar" class="principal" data-cuota="${c.falta ? faltaHoy : 0}" onclick="guardarBoton()">${textoBoton('', c.falta ? faltaHoy : 0)}</button>`;
  },
  historial(){
    return `<h1>Historial</h1>
      ${datos.ahorros.some(a => !a.oculto) ? `<label class="marcar"><input type="checkbox" id="todos" onchange="marcarTodos(this.checked)"> Seleccionar todo</label>` : ''}
      ${datos.ahorros.map((a,i) => a.oculto ? '' : `<div class="registro"><input type="checkbox" class="sel" value="${i}" aria-label="Seleccionar" onchange="contarMarcados()"><button class="fila" onclick="editarAhorro(${i})"><span><b>${diaNombre(a.f)}</b> ${texto(dia(a.f))}${a.sobrante ? ' (sobrante)' : ''}</span><span>${plata(a.v)} ✎</span></button></div>`).reverse().join('') || `<p class="gris">${datos.ahorros.length ? 'Lista limpia. Tu plata sigue guardada.' : 'Todavía no has guardado.'}</p>`}
      <button id="btnBorrar" class="borrar" onclick="borrarMarcados()" hidden></button>`;
  },
  pagos(){
    const c = cuentas();
    return `<h1>Mis pagos</h1><p class="gris">Toca una deuda cuando la pagues. Para cambiarla, ve a Ajustes.</p>
      <div class="cajas">${caja('En la mano', plata(c.mano))}${caja('Pagado', plata(c.pagado))}</div>
      ${(() => {
        // Se reparte lo que tienes en la mano en orden: verde si alcanza completa, barra amarilla en la que va cargando
        let resto = Math.max(c.mano, 0);
        return ordenadas().map(([d,i]) => {
          let estado = '', pct = 0, nota = '';
          if (!d.pagada){
            if (resto >= d.v){ estado = 'lista'; pct = 100; resto -= d.v; nota = '<br><small class="ok">✓ Ya te alcanza</small>'; }
            else if (resto > 0){ estado = 'carga'; pct = Math.round(resto / d.v * 100); nota = `<br><small class="car">Llevas ${plata(resto)} de ${plata(d.v)}</small>`; resto = 0; }
          }
          return `<button class="fila ${d.pagada ? 'pagada' : estado}" onclick="tocarDeuda(${i})"><span>${d.pagada ? '☑' : '☐'} ${texto(d.n)}${d.fecha ? `<br><small>${!d.pagada && d.fecha < hoy() ? '❗ Venció el' : 'Pagar el'} ${texto(dia(d.fecha))}</small>` : ''}${nota}</span><span>${plata(d.v)}</span>${pct ? `<i class="barra"><i style="width:${pct}%"></i></i>` : ''}</button>`;
        }).join('');
      })()}`;
  },
  ajustes(){
    const filas = datos ? ordenadas().map(([d,i]) => filaDeuda(d,i)).join('') : filaDeuda({}, '', true);
    return `<h1>${datos ? 'Ajustes' : '¡Empecemos!'}</h1>
      ${avisoNube()}
      <details class="grupo" id="grupoDeudas" ${datos ? '' : 'open'}>
        <summary><span>Mis deudas${datos ? ' (' + datos.deudas.length + ')' : ''}</span></summary>
        <div class="campos">
          <p class="gris" style="margin:0">Toca una deuda para cambiarla. Al terminar, toca Guardar cambios.</p>
          <div id="lista">${filas}</div>
          <button onclick="otraDeuda()">+ Agregar deuda</button>
        </div></details>
      <p class="gris">El plazo para juntar es automático: llega hasta el último día de pago.</p>
      <button class="principal" onclick="guardarAjustes()">Guardar cambios</button>
      ${datos ? `<details class="grupo"><summary>Empezar de nuevo</summary><div class="campos">
        <button onclick="mesNuevo()">Empezar mes nuevo (conserva lo que sobre)</button>
        <button class="borrar" onclick="deCero()">Empezar de cero (borra todo el historial)</button></div></details>
        <details class="grupo"><summary>Copia en GitHub</summary><div class="campos">${seccionNube()}</div></details>` : ''}
      <details class="grupo"><summary>Copia de seguridad a mano</summary><div class="campos">
        <textarea id="respaldo" style="min-height:80px" placeholder="Para recuperar, pega aquí tu respaldo"></textarea>
        ${datos ? '<button onclick="copiarRespaldo()">Copiar respaldo</button>' : ''}
        <button onclick="restaurar()">Restaurar respaldo</button></div></details>`;
  }
};

function dibujar(){
  if (datos) avanzarMeses();
  document.getElementById('app').innerHTML = pantallas[pantalla]();
  document.getElementById('app').className = 'pantalla-' + pantalla;
  document.getElementById('menu').hidden = !datos;
  document.getElementById('menu').style.display = datos ? '' : 'none';
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('activo', b.dataset.ir === pantalla));
}

document.querySelectorAll('nav button').forEach(b => b.onclick = () => { pantalla = b.dataset.ir; dibujar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && pantalla !== 'ajustes') dibujar(); });
// Arreglo de una sola vez: las cuentas de diciembre 2026 ya estaban pagas, así que pasan a enero
const deDiciembre = (datos?.deudas || []).filter(d => !d.pagada && d.fecha?.startsWith('2026-12'));
if (deDiciembre.length){ deDiciembre.forEach(mesSiguiente); datos.cambiado = Date.now(); guardarAqui(); }
window.addEventListener('online', () => subir());
document.addEventListener('visibilitychange', () => { if (!document.hidden) subir(); });
subir();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
dibujar();
