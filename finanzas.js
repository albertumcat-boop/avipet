// =========================================================
// AVIPET — finanzas.js  v5
// Dashboard completo por area con boton volver al menu
// =========================================================

import { db } from './firebase-config.js';
import {
  collection, addDoc, getDocs, query, where,
  updateDoc, deleteDoc, doc, getDoc, setDoc, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

let _tabFinanzas  = null;
let _periodoActual = 'hoy';
let _rangoDesde   = '';
let _rangoHasta   = '';
let _filtroDoctor = '';
let _ultimoResumenVet = null;

const _getCasheaFee = () => window._feeCashea || 0.035;
const IVA_PELU   = 0.16; // 16% IVA peluquería — aplica a peluquera, avipet y ayu. extra (no a ayu. principal)

// ─── PERIODO ──────────────────────────────────────────────
function _getFechasRango() {
  const hoy = new Date();
  const fmt  = function(d){ return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear(); };
  if (_periodoActual === 'hoy') return [fmt(hoy)];
  if (_periodoActual === 'semana') {
    const fechas = [];
    const diasDesdeElLunes = hoy.getDay() === 0 ? 6 : hoy.getDay() - 1;
    for (let i = diasDesdeElLunes; i >= 0; i--) {
      const d = new Date(hoy); d.setDate(hoy.getDate()-i); fechas.push(fmt(d));
    }
    return fechas;
  }
  if (_periodoActual === 'mes') {
    const fechas = [];
    for (let i = 1; i <= hoy.getDate(); i++) fechas.push(i+'/'+(hoy.getMonth()+1)+'/'+hoy.getFullYear());
    return fechas;
  }
  if (_periodoActual === 'rango' && _rangoDesde && _rangoHasta) {
    const fechas = [];
    const d0 = new Date(_rangoDesde + 'T00:00:00');
    const d1 = new Date(_rangoHasta + 'T00:00:00');
    for (var d = new Date(d0); d <= d1; d.setDate(d.getDate()+1)) {
      fechas.push(d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear());
    }
    return fechas;
  }
  return [fmt(hoy)];
}

function _labelPeriodo() {
  return { hoy:'Hoy', semana:'Esta semana', mes:'Este mes' }[_periodoActual] || 'Hoy';
}

// ─── RENDERIZAR: cabecera con volver + selector periodo ───
function _renderCabecera(contenedor, titulo, colorBtn) {
  const cab = document.createElement('div');
  cab.style.cssText = 'margin-bottom:12px;';
  // Botón volver
  const btnV = document.createElement('button');
  btnV.textContent = '← Volver';
  btnV.style.cssText = 'font-size:10px;font-weight:900;text-transform:uppercase;padding:6px 14px;border-radius:8px;border:none;background:#f1f5f9;color:#64748b;cursor:pointer;margin-bottom:10px;';
  btnV.onclick = function(){ window.mostrarMenuFinanzas(); };
  cab.appendChild(btnV);

  // Titulo
  const tit = document.createElement('p');
  tit.textContent = titulo;
  tit.style.cssText = 'font-size:16px;font-weight:900;color:#1e293b;margin:0 0 8px 0;text-transform:uppercase;';
  cab.appendChild(tit);

  // Selector periodo
  const sel = document.createElement('div');
  sel.style.cssText = 'display:flex;gap:4px;background:#f1f5f9;border-radius:10px;padding:3px;margin-bottom:8px;';
  ['hoy','semana','mes','rango'].forEach(function(p) {
    const b = document.createElement('button');
    b.textContent = { hoy:'Hoy', semana:'Semana', mes:'Mes', rango:'Rango' }[p];
    b.dataset.p = p;
    b.style.cssText = 'flex:1;padding:6px;border-radius:8px;border:none;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;transition:all .15s;';
    b.style.background = p === _periodoActual ? colorBtn : 'transparent';
    b.style.color      = p === _periodoActual ? '#fff' : '#64748b';
    b.onclick = function() {
      _periodoActual = p;
      rangoInputs.style.display = p === 'rango' ? 'flex' : 'none';
      if (p !== 'rango') {
        if (_tabFinanzas === 'veterinaria') window.mostrarDashboardVet();
        else if (_tabFinanzas === 'peluqueria') window.mostrarDashboardPelu();
      }
    };
    sel.appendChild(b);
  });
  cab.appendChild(sel);

  // Inputs de rango de fechas
  const rangoInputs = document.createElement('div');
  rangoInputs.style.cssText = 'display:' + (_periodoActual==='rango'?'flex':'none') + ';gap:6px;align-items:center;margin-bottom:10px;flex-wrap:wrap;';
  rangoInputs.innerHTML =
    '<label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;">Desde</label>' +
    '<input type="date" id="finRangoDesde" value="' + _rangoDesde + '" style="border:2px solid #e2e8f0;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:700;outline:none;flex:1;">' +
    '<label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;">Hasta</label>' +
    '<input type="date" id="finRangoHasta" value="' + _rangoHasta + '" style="border:2px solid #e2e8f0;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:700;outline:none;flex:1;">' +
    '<button style="background:' + colorBtn + ';color:#fff;border:none;border-radius:8px;padding:6px 14px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;" onclick="(function(){var d=document.getElementById(\'finRangoDesde\').value;var h=document.getElementById(\'finRangoHasta\').value;if(!d||!h)return alert(\'Selecciona ambas fechas\');window._finSetRango(d,h);})()">Buscar</button>';
  cab.appendChild(rangoInputs);

  window._finSetRango = function(d, h) {
    _rangoDesde = d; _rangoHasta = h; _periodoActual = 'rango';
    if (_tabFinanzas === 'veterinaria') window.mostrarDashboardVet();
    else if (_tabFinanzas === 'peluqueria') window.mostrarDashboardPelu();
  };
  contenedor.appendChild(cab);
}

// ─── TARJETA RESUMEN ──────────────────────────────────────
function _tarjeta(label, valor, bg, colorVal, sub) {
  return '<div style="background:' + bg + ';border-radius:12px;padding:10px;text-align:center;">' +
    '<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 2px 0;">' + label + '</p>' +
    '<p style="font-size:20px;font-weight:900;color:' + colorVal + ';margin:0;font-family:monospace;">' + valor + '</p>' +
    (sub ? '<p style="font-size:8px;color:#94a3b8;margin:2px 0 0 0;">' + sub + '</p>' : '') +
  '</div>';
}

// ─── AUTO-FETCH TASA (silencioso, igual que facturación) ──
async function _autoFetchTasa() {
  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', { signal: ctrl.signal });
    clearTimeout(tid);
    const data = await res.json();
    const tasa = parseFloat(data?.promedio || data?.price || 0);
    if (tasa > 1) {
      const tasaAnterior = window.tasaDolarHoy;
      window.tasaDolarHoy = tasa;
      localStorage.setItem('tasaDolarAvipet', tasa);
      if (Math.abs(tasa - tasaAnterior) > 0.10) {
        setDoc(doc(db, 'configuracion', 'tasa'), { valor: tasa, actualizado: serverTimestamp() }).catch(()=>{});
      }
    }
  } catch (_) {}
}

// ─── MENU PRINCIPAL ───────────────────────────────────────
window.mostrarMenuFinanzas = async () => {
  _tabFinanzas = null;
  const listaDiv = document.getElementById('listaReporte');
  if (!listaDiv) return;
  listaDiv.innerHTML = '<p style="text-align:center;padding:12px;font-size:10px;color:#94a3b8;font-weight:700;">Cargando...</p>';
  _autoFetchTasa();

  // Consultar deudas pendientes para mostrar alertas
  // personaId: darwin, joan, peluquera, ayu1, ayuext
  const deudasPorPersona = {};
  try {
    const snapD = await getDocs(collection(db, "deudas"));
    snapD.forEach(function(d) {
      const r = d.data();
      if (r.estado !== 'pagado') {
        const pid = r.personaId || 'otro';
        if (!deudasPorPersona[pid]) deudasPorPersona[pid] = 0;
        deudasPorPersona[pid] += parseFloat(r.monto||0);
      }
    });
  } catch(e) { /* Si falla, seguimos sin alertas */ }

  listaDiv.innerHTML = '';

  // Deudas que afectan a cada boton
  // veterinaria: darwin + joan
  const deudaVet = (deudasPorPersona['darwin']||0) + (deudasPorPersona['joan']||0);
  // peluqueria: peluquera + ayu1 + ayuext
  const deudaPelu = (deudasPorPersona['peluquera']||0) + (deudasPorPersona['ayu1']||0) + (deudasPorPersona['ayuext']||0);
  // total deudas
  const deudaTotal = Object.values(deudasPorPersona).reduce(function(a,b){return a+b;}, 0);

  const botones = [
    { tab:'veterinaria', label:'Veterinaria',       color:'#1d4ed8', bg:'#eff6ff', border:'#bfdbfe', desc:'Consultas, doctores, insumos', deuda: deudaVet  },
    { tab:'peluqueria',  label:'Peluqueria',         color:'#7c3aed', bg:'#faf5ff', border:'#e9d5ff', desc:'Servicios, ayudantes, cobros', deuda: deudaPelu },
    { tab:'cashea',      label:'Cashea',             color:'#0f766e', bg:'#f0fdfa', border:'#99f6e4', desc:'Ventas financiadas — cobro los martes', deuda: 0 },
    { tab:'deudas',      label:'Deudas y Prestamos', color:'#dc2626', bg:'#fef2f2', border:'#fca5a5', desc:'Prestamos pendientes',          deuda: deudaTotal },
    { tab:'rentabilidad', label:'Rentabilidad',        color:'#0369a1', bg:'#f0f9ff', border:'#bae6fd', desc:'Análisis por servicio y doctor', deuda: 0 },
    { tab:'directorio',   label:'Directorio Clientes', color:'#065f46', bg:'#f0fdf4', border:'#bbf7d0', desc:'Historial y frecuencia de visitas', deuda: 0 },
  ];

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:4px 0;';

  botones.forEach(function(b) {
    const tieneDeuda = b.deuda > 0;
    // Si tiene deuda, el borde y fondo del boton se torna de alerta
    const borderFinal = tieneDeuda ? '#fca5a5' : b.border;
    const btn = document.createElement('button');
    btn.style.cssText = 'width:100%;padding:14px 16px;border-radius:14px;border:2px solid '+borderFinal+';background:'+b.bg+
      ';cursor:pointer;display:flex;align-items:center;justify-content:space-between;text-align:left;position:relative;';

    const badgeDeuda = tieneDeuda
      ? '<span style="background:#dc2626;color:#fff;font-size:8px;font-weight:900;padding:3px 8px;border-radius:20px;text-transform:uppercase;white-space:nowrap;">Deuda $'+b.deuda.toFixed(2)+'</span>'
      : '';

    btn.innerHTML =
      '<div style="flex:1;">' +
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:'+(tieneDeuda?'4':'0')+'px;">' +
          '<p style="font-size:14px;font-weight:900;color:'+b.color+';margin:0;">'+b.label+'</p>' +
          badgeDeuda +
        '</div>' +
        '<p style="font-size:10px;color:#94a3b8;margin:0;">'+b.desc+'</p>' +
      '</div>' +
      '<span style="font-size:20px;color:'+b.color+';margin-left:10px;">&rarr;</span>';

    btn.onclick = (function(tab){
      return function(){
        if (tab === 'veterinaria') { _tabFinanzas='veterinaria'; window.mostrarDashboardVet(); }
        else if (tab === 'peluqueria') { _tabFinanzas='peluqueria'; window.mostrarDashboardPelu(); }
        else if (tab === 'cashea') { window.mostrarDashboardCashea(); }
        else if (tab === 'deudas') { window.abrirModuloDeudas(); }
        else if (tab === 'rentabilidad') { window.abrirAnalisisRentabilidad(); }
        else if (tab === 'directorio') { window.abrirDirectorioClientes(); }
      };
    })(b.tab);
    wrap.appendChild(btn);
  });

  listaDiv.appendChild(wrap);
};

// ─── DASHBOARD VETERINARIA ────────────────────────────────
window.mostrarDashboardVet = async () => {
  _tabFinanzas = 'veterinaria';
  const listaDiv = document.getElementById('listaReporte');
  if (!listaDiv) return;
  listaDiv.innerHTML = '<p style="text-align:center;padding:16px;font-size:10px;font-weight:900;color:#94a3b8;">Cargando '+_labelPeriodo()+'...</p>';

  try {
    const fechas = _getFechasRango();
    const snap = await getDocs(collection(db, "consultas"));
    // Primero: todas las consultas del período (sin filtro de doctor) para armar los botones
    const todasConsultas = [];
    snap.forEach(function(d){
      const r=d.data();
      if(!fechas.includes(r.fechaSimple) || r.vacunaPagadaAnteriormente || r.esMuestra) return;
      todasConsultas.push({id:d.id,...r});
    });
    // Luego aplicar filtro de doctor
    const consultas = _filtroDoctor
      ? todasConsultas.filter(c => (c.doctor||'').trim().toLowerCase() === _filtroDoctor.toLowerCase())
      : todasConsultas;
    consultas.sort(function(a,b){ return (b.fecha&&a.fecha)?(b.fecha.seconds||0)-(a.fecha.seconds||0):0; });

    // Deudas por doctor (ID normalizado = nombre en minúscula sin espacios)
    const deudasDocMap = {};
    const detDeudasDocMap = {};
    try {
      const snapD = await getDocs(collection(db, "deudas"));
      snapD.forEach(function(d){
        const r = d.data();
        if (r.estado !== 'pagado') {
          const pid = (r.personaId||'').toLowerCase();
          if (!deudasDocMap[pid]) { deudasDocMap[pid]=0; detDeudasDocMap[pid]=[]; }
          deudasDocMap[pid] += parseFloat(r.monto||0);
          detDeudasDocMap[pid].push({ desc:r.descripcion||'---', monto:parseFloat(r.monto||0) });
        }
      });
    } catch(e) { console.warn('[Finanzas] Error cargando deudas:', e.message); }

    listaDiv.innerHTML = '';
    const contenedor = document.createElement('div');
    _renderCabecera(contenedor, 'Veterinaria', '#1d4ed8');

    // ── Filtro por doctor — extraído de TODAS las consultas del período ──
    const _doctoresEnDatos = [...new Set(todasConsultas.map(c => (c.doctor||'Sin doctor').trim()))].sort();
    const nombresDoctores = ['', ..._doctoresEnDatos];

    const filtroDocDiv = document.createElement('div');
    filtroDocDiv.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:12px;flex-wrap:wrap;';
    filtroDocDiv.innerHTML = '<span style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;white-space:nowrap;">Doctor:</span>';
    nombresDoctores.forEach(function(nombre) {
      const btn = document.createElement('button');
      btn.textContent = nombre || 'Todos';
      const activo = _filtroDoctor === nombre;
      btn.style.cssText = 'padding:5px 12px;border-radius:8px;border:none;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;background:' + (activo?'#1d4ed8':'#f1f5f9') + ';color:' + (activo?'#fff':'#64748b') + ';';
      btn.onclick = function() { _filtroDoctor = nombre; window.mostrarDashboardVet(); };
      filtroDocDiv.appendChild(btn);
    });
    contenedor.appendChild(filtroDocDiv);

    // ── Agrupar por doctor ───────────────────────────────
    const porDoctor = {};
    let brutoTotal=0, insumosTotal=0, comisionTotal=0, casheaFeeTotal=0;
    const feeCashea = _getCasheaFee();

    consultas.forEach(function(c){
      const nombreDoc = (c.doctor||'Sin doctor').trim();
      if (!porDoctor[nombreDoc]) {
        porDoctor[nombreDoc] = { consultas:[], servicios:{}, formasPago:{dolares:0,movil:0,cashea:0,mixto:0,mixtoUSD:0,mixtoBS:0,otro:0},
          comision:0, bruto:0, insumos:0, casheaFee:0, casheaFeeDoc:0, ivaDocTotal:0, consultasDetalle:[] };
      }
      const g = porDoctor[nombreDoc];
      g.consultas.push(c);
      const v=parseFloat(c.montoVenta||0), ins=parseFloat(c.montoInsumos||0);
      g.bruto+=v; g.insumos+=ins;
      brutoTotal+=v; insumosTotal+=ins;

      const fp = c.formaPago || 'otro';
      const esCashea = fp === 'cashea';
      if (fp === 'dolares') g.formasPago.dolares += v;
      else if (fp === 'movil') g.formasPago.movil += v;
      else if (fp === 'cashea') { g.formasPago.cashea += v; }
      else if (fp === 'mixto') {
        g.formasPago.mixto += v;
        g.formasPago.mixtoUSD += parseFloat(c.montoPagadoUSD || v/2);
        g.formasPago.mixtoBS  += parseFloat(c.montoPagadoBS  || v/2);
      }
      else g.formasPago.otro += v;

      // ── Recalcular comisión con fórmula correcta (igual que buscador) ──
      const servsConPorcDoc = (c.serviciosRealizados||[]).filter(s => s.porcDoc != null);
      const hayPorcDoc = servsConPorcDoc.length > 0;
      let cComision=0, cIva=0, cCashea=0;
      const detServs = [];

      if (hayPorcDoc) {
        servsConPorcDoc.forEach(function(s) {
          const sp = parseFloat(s.precio||0);
          const si = parseFloat(s.costoInsumos||0);
          const sPorcDoc = parseFloat(s.porcDoc);
          const sBruto = Math.max(0, sp - si) * sPorcDoc / 100;
          const sBase = parseFloat(s.montoBaseIVA ?? sp);
          const sAliq = parseFloat(s.alicuotaIVA ?? 16);
          const sIva = (sBase - sBase / (1 + sAliq / 100)) * sPorcDoc / 100;
          const sCashea = esCashea ? sp * feeCashea * sPorcDoc / 100 : 0;
          const sNeto = Math.max(0, sBruto - sIva - sCashea);
          cComision += sBruto; cIva += sIva; cCashea += sCashea;
          detServs.push({ nombre:(s.nombre||'').trim().toUpperCase(), precio:sp, insumos:si,
            porcDoc:sPorcDoc, bruto:sBruto, baseIva:sBase, aliq:sAliq, iva:sIva,
            cashea:sCashea, neto:sNeto, esCashea });
          // Acumular tabla de servicios
          const key = detServs[detServs.length-1].nombre + (esCashea?'||cashea':'||normal');
          if(!g.servicios[key]) g.servicios[key]={nombre:detServs[detServs.length-1].nombre, count:0,
            total:0, comisionDoc:0, ivaDoc:0, casheaDoc:0, netoDoc:0, alicuotaIVA:sAliq, cashea:esCashea};
          g.servicios[key].count++;
          g.servicios[key].total += sp;
          g.servicios[key].comisionDoc += sBruto;
          g.servicios[key].ivaDoc += sIva;
          g.servicios[key].casheaDoc += sCashea;
          g.servicios[key].netoDoc += sNeto;
        });
      } else {
        // Fallback: pagoDoctor guardado
        const p = parseFloat(c.pagoDoctor||0);
        cComision = p;
        (c.serviciosRealizados||[]).forEach(function(s) {
          const sp = parseFloat(s.precio||0);
          const sBase = parseFloat(s.montoBaseIVA ?? sp);
          const sAliq = parseFloat(s.alicuotaIVA ?? 16);
          const sRate = v > 0 ? p / v : 0;
          const sIva = (sBase - sBase / (1 + sAliq / 100)) * sRate;
          const sCashea = esCashea ? sp * feeCashea * sRate : 0;
          const sBruto = sp * sRate;
          const sNeto = Math.max(0, sBruto - sIva - sCashea);
          cIva += sIva; cCashea += sCashea;
          detServs.push({ nombre:(s.nombre||'').trim().toUpperCase(), precio:sp, insumos:0,
            porcDoc:sRate*100, bruto:sBruto, baseIva:sBase, aliq:sAliq, iva:sIva,
            cashea:sCashea, neto:sNeto, esCashea });
          const key = (s.nombre||'').trim().toUpperCase() + (esCashea?'||cashea':'||normal');
          if(!g.servicios[key]) g.servicios[key]={nombre:(s.nombre||'').trim().toUpperCase(), count:0,
            total:0, comisionDoc:0, ivaDoc:0, casheaDoc:0, netoDoc:0, alicuotaIVA:sAliq, cashea:esCashea};
          g.servicios[key].count++;
          g.servicios[key].total += sp;
          g.servicios[key].comisionDoc += sBruto;
          g.servicios[key].ivaDoc += sIva;
          g.servicios[key].casheaDoc += sCashea;
          g.servicios[key].netoDoc += sNeto;
        });
      }

      g.comision += cComision;
      g.ivaDocTotal += cIva;
      g.casheaFeeDoc += cCashea;
      if (esCashea) { const feeTotal = v * feeCashea; g.casheaFee += feeTotal; casheaFeeTotal += feeTotal; }
      g.consultasDetalle.push({ fecha:c.fecha||c.fechaRegistro||'', paciente:c.nombreMascota||c.paciente||'', servicios:detServs,
        comision:cComision, iva:cIva, cashea:cCashea, neto:Math.max(0,cComision-cIva-cCashea), esCashea, fp,
        hematologia: c.cirugiaEquipo?.hematologia || false });

      // Distribuir cirugías en equipo a los doctores ayudantes
      if (c.cirugiaEquipo) {
        const eq = c.cirugiaEquipo;
        const netoXDoc = parseFloat(eq.netoPorParticipante || eq.partePorDoctor || 0);
        const nomCir = (eq.nombre || 'CIRUGÍA').trim().toUpperCase();
        (eq.doctores || []).forEach(function(docAy) {
          if (!docAy || docAy === nombreDoc) return; // principal ya procesado arriba
          if (!porDoctor[docAy]) {
            porDoctor[docAy] = { consultas:[], servicios:{}, formasPago:{dolares:0,movil:0,cashea:0,mixto:0,mixtoUSD:0,mixtoBS:0,otro:0},
              comision:0, bruto:0, insumos:0, casheaFee:0, casheaFeeDoc:0, ivaDocTotal:0, consultasDetalle:[], _soloEquipo:true };
          }
          const gAy = porDoctor[docAy];
          const keyCir = nomCir + '||equipo';
          if (!gAy.servicios[keyCir]) gAy.servicios[keyCir] = {
            nombre: nomCir, count:0, total:0, comisionDoc:0, ivaDoc:0, casheaDoc:0, netoDoc:0,
            alicuotaIVA: eq.alicuotaIVA || 0, cashea: esCashea, esEquipoCirugia: true
          };
          gAy.servicios[keyCir].count++;
          gAy.servicios[keyCir].netoDoc += netoXDoc;
          gAy.servicios[keyCir].comisionDoc += netoXDoc;
          gAy.comision += netoXDoc;
        });
      }
    });
    consultas.forEach(c => { comisionTotal += (c.serviciosRealizados||[]).filter(s=>s.porcDoc!=null).reduce((sum,s)=>{
      const sp=parseFloat(s.precio||0),si=parseFloat(s.costoInsumos||0),b=Math.max(0,sp-si)*parseFloat(s.porcDoc)/100; return sum+b;},0) || parseFloat(c.pagoDoctor||0); });
    // Incluir en comisionTotal las partes de cirugía de doctores ayudantes
    Object.values(porDoctor).forEach(function(gx) {
      if (gx._soloEquipo) comisionTotal += gx.comision;
    });

    // El fee Cashea se divide: el doctor absorbe 10% de su comisión, Avipet absorbe el resto
    const casheaFeeDocTotal = Object.values(porDoctor).reduce((s, g) => s + g.casheaFeeDoc, 0);
    const casheaFeeAvipet   = casheaFeeTotal - casheaFeeDocTotal;
    const netoAvipet = brutoTotal - insumosTotal - comisionTotal - casheaFeeAvipet;

    // ── Tarjetas globales ────────────────────────────────
    const fila1 = document.createElement('div');
    fila1.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px;';
    fila1.innerHTML =
      _tarjeta('Bruto cobrado', '$'+brutoTotal.toFixed(2), '#f8fafc', '#1e293b', consultas.length+' servicio'+(consultas.length!==1?'s':'')) +
      _tarjeta('Insumos gastados', '$'+insumosTotal.toFixed(2), '#fffbeb', '#92400e', 'costo materiales');
    contenedor.appendChild(fila1);

    if (casheaFeeTotal > 0) {
      const filaCashea = document.createElement('div');
      filaCashea.style.cssText = 'background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:12px;padding:10px;margin-bottom:8px;';
      filaCashea.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<div>' +
            '<p style="font-size:8px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0;">🟣 Comisión Cashea (' + (_getCasheaFee()*100).toFixed(1) + '%) — compartida</p>' +
            '<p style="font-size:9px;color:#94a3b8;margin:2px 0 0 0;">Descontado sobre precio de cada servicio</p>' +
          '</div>' +
          '<p style="font-size:20px;font-weight:900;color:#7c3aed;font-family:monospace;margin:0;">-$'+casheaFeeTotal.toFixed(2)+'</p>' +
        '</div>' +
        '<p style="font-size:8px;color:#94a3b8;margin:6px 0 0 0;">Descontado del total antes de distribuir entre doctores y Avipet.</p>';
      contenedor.appendChild(filaCashea);
    }

    // ── Sección por doctor ───────────────────────────────
    const coloresDoc = {
      darwin: { color:'#1d4ed8', bg:'#eff6ff', borde:'#bfdbfe' },
      joan:   { color:'#15803d', bg:'#f0fdf4', borde:'#86efac' },
    };
    function _colorDoc(nombre) {
      const n = nombre.toLowerCase();
      if (n.includes('darwin')) return coloresDoc.darwin;
      if (n.includes('joan'))   return coloresDoc.joan;
      return { color:'#64748b', bg:'#f8fafc', borde:'#e2e8f0' };
    }

    Object.keys(porDoctor).sort().forEach(function(nombreDoc) {
      const g = porDoctor[nombreDoc];
      const col = _colorDoc(nombreDoc);
      const pid = nombreDoc.toLowerCase().replace(/\s+/g,'').replace('dr.','').replace('dra.','').trim();
      const deuda = deudasDocMap[pid] || deudasDocMap[Object.keys(deudasDocMap).find(k=>nombreDoc.toLowerCase().includes(k))||''] || 0;
      const detDeuda = detDeudasDocMap[pid] || detDeudasDocMap[Object.keys(detDeudasDocMap).find(k=>nombreDoc.toLowerCase().includes(k))||''] || [];

      const secDoc = document.createElement('div');
      secDoc.style.cssText = 'background:'+col.bg+';border:1.5px solid '+col.borde+';border-radius:14px;padding:12px;margin-bottom:10px;';

      // Cabecera doctor
      const cabDoc = document.createElement('div');
      cabDoc.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid '+col.borde+';';
      cabDoc.innerHTML =
        '<div>' +
          '<p style="font-size:12px;font-weight:900;color:'+col.color+';margin:0;text-transform:uppercase;">🩺 '+nombreDoc+'</p>' +
          '<p style="font-size:9px;color:#64748b;margin:2px 0 0 0;">'+(g._soloEquipo ? '🔪 Cirugía en equipo' : g.consultas.length+' atención'+(g.consultas.length!==1?'es':''))+' · '+_labelPeriodo()+'</p>' +
        '</div>' +
        '<div style="text-align:right;">' +
          '<p style="font-size:9px;font-weight:900;color:#64748b;margin:0;text-transform:uppercase;">Dr. Neto</p>' +
          (g.ivaDocTotal > 0 || g.casheaFeeDoc > 0
            ? '<p style="font-size:10px;font-weight:700;color:#94a3b8;margin:0;font-family:monospace;text-decoration:line-through;">$'+g.comision.toFixed(2)+'</p>' +
              (g.ivaDocTotal>0?'<p style="font-size:9px;color:#ef4444;margin:0;">−IVA $'+g.ivaDocTotal.toFixed(2)+'</p>':'')+
              (g.casheaFeeDoc>0?'<p style="font-size:9px;color:#7c3aed;margin:0;">🟣 −Cashea $'+g.casheaFeeDoc.toFixed(2)+'</p>':'')+
              '<p style="font-size:20px;font-weight:900;color:'+col.color+';margin:0;font-family:monospace;">$'+Math.max(0,g.comision-g.ivaDocTotal-g.casheaFeeDoc).toFixed(2)+'</p>'
            : '<p style="font-size:20px;font-weight:900;color:'+col.color+';margin:0;font-family:monospace;">$'+g.comision.toFixed(2)+'</p>') +
        '</div>';
      secDoc.appendChild(cabDoc);

      // Deuda si aplica
      if (deuda > 0) {
        const deudaEl = document.createElement('div');
        deudaEl.style.cssText = 'background:#dc2626;border-radius:8px;padding:6px 10px;margin-bottom:8px;';
        deudaEl.innerHTML = '<p style="font-size:9px;font-weight:900;color:#fff;margin:0;">⚠️ Deuda: $'+deuda.toFixed(2)+'</p>' +
          detDeuda.map(function(d){ return '<p style="font-size:8px;color:rgba(255,255,255,.8);margin:2px 0 0 0;">- '+d.desc+'</p>'; }).join('');
        secDoc.appendChild(deudaEl);
      }

      // Desglose de servicios
      const serviciosOrdenados = Object.entries(g.servicios).sort(function(a,b){ return b[1].count - a[1].count; });
      const comisionRate = g.bruto > 0 ? g.comision / g.bruto : 0;
      if (serviciosOrdenados.length > 0) {
        const titServ = document.createElement('p');
        titServ.style.cssText = 'font-size:8px;font-weight:900;color:'+col.color+';text-transform:uppercase;margin:0 0 5px 0;letter-spacing:.05em;';
        titServ.textContent = 'Servicios realizados';
        secDoc.appendChild(titServ);

        // Tabla con cabecera
        const tabla = document.createElement('table');
        tabla.style.cssText = 'width:100%;border-collapse:collapse;font-size:9px;';
        tabla.innerHTML =
          '<thead><tr style="background:'+col.color+';color:#fff;">' +
            '<th style="padding:5px 6px;text-align:left;border-radius:6px 0 0 0;">Servicio</th>' +
            '<th style="padding:5px 6px;text-align:center;">x</th>' +
            '<th style="padding:5px 6px;text-align:right;">Bruto</th>' +
            '<th style="padding:5px 6px;text-align:right;">−IVA</th>' +
            '<th style="padding:5px 6px;text-align:right;">−Cashea</th>' +
            '<th style="padding:5px 6px;text-align:right;border-radius:0 6px 0 0;">Neto Dr.</th>' +
          '</tr></thead><tbody>';

        serviciosOrdenados.forEach(function(entry, idx) {
          const data = entry[1];
          const esEquipo = !!data.esEquipoCirugia;
          const bg = esEquipo ? '#fef9c3' : (idx % 2 === 0 ? '#f8fafc' : '#fff');
          const borde = esEquipo ? '#fde047' : (data.cashea ? '#7c3aed' : col.color);
          tabla.querySelector('tbody').innerHTML +=
            '<tr style="background:'+bg+';border-left:3px solid '+borde+';">' +
              '<td style="padding:5px 6px;font-weight:700;color:#1e293b;text-transform:uppercase;font-size:9px;">'+(esEquipo?'🔪 ':'')+data.nombre+'</td>' +
              '<td style="padding:5px 6px;text-align:center;color:#64748b;font-weight:700;">'+data.count+'</td>' +
              '<td style="padding:5px 6px;text-align:right;font-family:monospace;color:#64748b;">'+(esEquipo?'—':'$'+(data.comisionDoc||0).toFixed(2))+'</td>' +
              '<td style="padding:5px 6px;text-align:right;color:#ef4444;font-family:monospace;">'+(esEquipo?'—':(data.ivaDoc>0?'−$'+data.ivaDoc.toFixed(2):'—'))+'</td>' +
              '<td style="padding:5px 6px;text-align:right;color:#7c3aed;font-family:monospace;">'+(esEquipo?'—':(data.casheaDoc>0?'−$'+data.casheaDoc.toFixed(2):'—'))+'</td>' +
              '<td style="padding:5px 6px;text-align:right;font-weight:900;font-family:monospace;color:'+(esEquipo?'#854d0e':col.color)+';">$'+(data.netoDoc||0).toFixed(2)+'</td>' +
            '</tr>';
        });
        tabla.innerHTML += '</tbody>';
        secDoc.appendChild(tabla);
      } else {
        secDoc.innerHTML += '<p style="font-size:9px;color:#94a3b8;font-style:italic;">Sin servicios detallados</p>';
      }

      // Mini-resumen financiero del doctor
      const comisionAjustada = g.comision - g.casheaFeeDoc;
      const netoDocAvipet    = g.bruto - g.insumos - g.comision - (g.casheaFee - g.casheaFeeDoc);
      const miniRes = document.createElement('div');
      miniRes.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;padding-top:6px;border-top:1px solid '+col.borde+';';
      miniRes.innerHTML =
        '<span style="font-size:8px;color:#92400e;font-weight:700;">Insumos: $'+g.insumos.toFixed(2)+'</span>' +
        (g.casheaFeeDoc > 0 ? '<span style="font-size:8px;color:#7c3aed;font-weight:700;">🟣 Su 10% Cashea (de $'+g.casheaFee.toFixed(2)+' total): -$'+g.casheaFeeDoc.toFixed(2)+'</span>' : '') +
        '<span style="font-size:8px;color:#16a34a;font-weight:700;">Avipet: $'+netoDocAvipet.toFixed(2)+'</span>';
      secDoc.appendChild(miniRes);

      // Desglose por forma de pago
      const fp = g.formasPago;
      const hayFp = fp.dolares > 0 || fp.movil > 0 || fp.cashea > 0 || fp.mixto > 0 || fp.otro > 0;
      if (hayFp) {
        const fpDiv = document.createElement('div');
        fpDiv.style.cssText = 'margin-top:8px;padding-top:6px;border-top:1px solid '+col.borde+';';
        const fpTit = document.createElement('p');
        fpTit.style.cssText = 'font-size:8px;font-weight:900;color:'+col.color+';text-transform:uppercase;margin:0 0 5px 0;letter-spacing:.05em;';
        fpTit.textContent = 'Formas de pago';
        fpDiv.appendChild(fpTit);
        const fpRow = document.createElement('div');
        fpRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
        const mixtoLabel = fp.mixto > 0 ? '🔀 Mixto ($'+fp.mixtoUSD.toFixed(2)+' USD + $'+fp.mixtoBS.toFixed(2)+' Bs)' : '🔀 Mixto';
        const pagoItems = [
          { label:'💵 Dólares', val: fp.dolares, color:'#15803d', bg:'#f0fdf4' },
          { label:'📲 Pago Móvil / Tarjeta', val: fp.movil, color:'#1d4ed8', bg:'#eff6ff' },
          { label:'🟣 Cashea', val: fp.cashea, color:'#7c3aed', bg:'#faf5ff' },
          { label: mixtoLabel, val: fp.mixto, color:'#0f766e', bg:'#f0fdfa' },
          { label:'Sin registro', val: fp.otro, color:'#64748b', bg:'#f8fafc' },
        ];
        pagoItems.forEach(function(item) {
          if (item.val <= 0) return;
          const chip = document.createElement('div');
          chip.style.cssText = 'background:'+item.bg+';border-radius:8px;padding:5px 10px;';
          chip.innerHTML = '<p style="font-size:8px;font-weight:700;color:'+item.color+';margin:0;">'+item.label+'</p>' +
            '<p style="font-size:13px;font-weight:900;color:'+item.color+';margin:0;font-family:monospace;">$'+item.val.toFixed(2)+'</p>';
          fpRow.appendChild(chip);
        });
        fpDiv.appendChild(fpRow);
        secDoc.appendChild(fpDiv);
      }

      // Badge si es doctor que solo participa en cirugías en equipo (sin consultas propias)
      if (g._soloEquipo) {
        const badgeEq = document.createElement('div');
        badgeEq.style.cssText = 'display:inline-block;font-size:8px;font-weight:900;color:#854d0e;background:#fef9c3;border:1px solid #fde047;border-radius:6px;padding:2px 7px;margin-bottom:6px;';
        badgeEq.textContent = '🔪 Participa solo en cirugías en equipo';
        secDoc.insertBefore(badgeEq, secDoc.firstChild);
      }

      // Descuento de deuda (si tiene deuda) — input vacío, usuario escribe monto a descontar
      const deudaInputId = 'inp_deuda_' + pid;
      if (deuda > 0) {
        const deudaDescDiv = document.createElement('div');
        deudaDescDiv.style.cssText = 'background:#fef2f2;border:1.5px solid #fca5a5;border-radius:10px;padding:10px;margin-top:8px;';
        deudaDescDiv.innerHTML =
          '<p style="font-size:9px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0 0 4px 0;">💳 Descontar deuda del pago — Deuda total: $'+deuda.toFixed(2)+'</p>' +
          '<input id="'+deudaInputId+'" type="number" min="0.01" max="'+deuda.toFixed(2)+'" step="0.01" placeholder="Monto a descontar (dejar vacío si no aplica)" ' +
            'style="width:100%;box-sizing:border-box;border:1.5px solid #fca5a5;border-radius:6px;padding:5px 8px;font-size:13px;font-weight:900;color:#dc2626;text-align:center;">';
        secDoc.appendChild(deudaDescDiv);
      }

      // Botones imprimir doctor
      const botonesImp = document.createElement('div');
      botonesImp.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;';
      const btnSimple = document.createElement('button');
      btnSimple.innerHTML = '🖨️ Tiquera';
      btnSimple.style.cssText = 'padding:8px;background:#f1f5f9;color:'+col.color+';border:2px solid '+col.borde+';border-radius:8px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;';
      const btnDetallado = document.createElement('button');
      btnDetallado.innerHTML = '🖨️ Detallado';
      btnDetallado.style.cssText = 'padding:8px;background:'+col.color+';color:#fff;border:none;border-radius:8px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;';
      // Botón solo descontar (sin ticket)
      const btnSoloDesc = document.createElement('button');
      btnSoloDesc.innerHTML = '✅ Solo descontar';
      btnSoloDesc.style.cssText = 'padding:8px;background:#16a34a;color:#fff;border:none;border-radius:8px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;grid-column:1/-1;';
      botonesImp.style.gridTemplateColumns = '1fr 1fr';
      (function(nd, gd, dd, inputId) {
        async function _imprimir(tipo) {
          const inp = document.getElementById(inputId);
          const abono = inp ? parseFloat(inp.value) || 0 : 0;
          if (abono > 0) {
            if (abono > dd + 0.001) return Swal.fire({ icon:'warning', title:'Monto mayor a la deuda', text:'Máximo: $'+dd.toFixed(2) });
            const conf = await Swal.fire({
              icon:'question', title:'Descontar deuda',
              html:'<p>Se descontarán <b style="color:#dc2626;">$'+abono.toFixed(2)+'</b> de la deuda de <b>'+nd+'</b>.</p>',
              showCancelButton:true, confirmButtonText:'Confirmar', confirmButtonColor:'#dc2626', cancelButtonText:'Cancelar'
            });
            if (!conf.isConfirmed) return;
            await window._aplicarDeduccionDoc(nd, dd, abono);
            const deudaRestante = Math.max(0, dd - abono);
            if (tipo === 'simple') window._imprimirReporteDoctorSimple(nd, gd, deudaRestante, abono);
            else window._imprimirReporteDoctor(nd, gd, deudaRestante, abono);
            window.mostrarDashboardVet && window.mostrarDashboardVet();
          } else {
            if (tipo === 'simple') window._imprimirReporteDoctorSimple(nd, gd, dd, 0);
            else window._imprimirReporteDoctor(nd, gd, dd, 0);
          }
        }
        async function _soloDescontar() {
          const inp = document.getElementById(inputId);
          const abono = inp ? parseFloat(inp.value) || 0 : 0;
          if (abono <= 0) return Swal.fire({ icon:'warning', title:'Monto inválido', text:'Escribe un monto a descontar' });
          if (abono > dd + 0.001) return Swal.fire({ icon:'warning', title:'Monto mayor a la deuda', text:'Máximo: $'+dd.toFixed(2) });
          const conf = await Swal.fire({
            icon:'question', title:'Descontar deuda',
            html:'<p>Se descontarán <b style="color:#dc2626;">$'+abono.toFixed(2)+'</b> de la deuda de <b>'+nd+'</b>.</p>' +
                 '<p style="color:#64748b;font-size:12px;">Deuda restante: $'+(Math.max(0,dd-abono)).toFixed(2)+'</p>',
            showCancelButton:true, confirmButtonText:'Confirmar', confirmButtonColor:'#16a34a', cancelButtonText:'Cancelar'
          });
          if (!conf.isConfirmed) return;
          await window._aplicarDeduccionDoc(nd, dd, abono);
          const resto = Math.max(0, dd - abono);
          await Swal.fire({ icon:'success', title:'Descuento registrado',
            html:'<p><b>$'+abono.toFixed(2)+'</b> descontados de la deuda de '+nd+'.</p>' +
                 (resto > 0 ? '<p style="color:#dc2626;">Deuda restante: <b>$'+resto.toFixed(2)+'</b></p>' : '<p style="color:#16a34a;font-weight:900;">¡Deuda saldada!</p>'),
            timer:2500, showConfirmButton:false });
          window.mostrarDashboardVet && window.mostrarDashboardVet();
        }
        btnSimple.onclick    = function() { _imprimir('simple'); };
        btnDetallado.onclick = function() { _imprimir('detallado'); };
        btnSoloDesc.onclick  = function() { _soloDescontar(); };
      })(nombreDoc, g, deuda, deudaInputId);
      botonesImp.appendChild(btnSimple);
      botonesImp.appendChild(btnDetallado);
      botonesImp.appendChild(btnSoloDesc);
      secDoc.appendChild(botonesImp);
      contenedor.appendChild(secDoc);
    });

    if (consultas.length === 0) {
      const vacio = document.createElement('p');
      vacio.style.cssText = 'text-align:center;color:#94a3b8;font-size:10px;font-weight:900;padding:20px;';
      vacio.textContent = 'Sin consultas para este periodo';
      contenedor.appendChild(vacio);
    }

    // Guardar datos del último reporte para descargar/guardar en nube
    _ultimoResumenVet = { brutoTotal, insumosTotal, comisionTotal, casheaFeeTotal, netoAvipet, porDoctor, periodo: _labelPeriodo(), filtroDoctor: _filtroDoctor };

    // ── Neto Avipet total ────────────────────────────────
    const netoCard = document.createElement('div');
    netoCard.style.cssText = 'background:'+(netoAvipet>=0?'#1d4ed8':'#dc2626')+';border-radius:14px;padding:14px;text-align:center;margin-bottom:12px;';
    netoCard.innerHTML =
      '<p style="font-size:9px;font-weight:900;color:rgba(255,255,255,0.7);text-transform:uppercase;margin:0;">Neto Avipet — '+_labelPeriodo()+'</p>' +
      '<p style="font-size:32px;font-weight:900;color:#fff;margin:4px 0;font-family:monospace;">$'+netoAvipet.toFixed(2)+'</p>' +
      '<p style="font-size:9px;color:rgba(255,255,255,0.6);margin:0;">Bruto - Insumos - Doctores</p>';
    contenedor.appendChild(netoCard);

    // Botones acción
    const acciones = document.createElement('div');
    acciones.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:14px;';
    acciones.innerHTML =
      '<button onclick="window.descargarReporte()" style="background:#f1f5f9;color:#64748b;border:none;border-radius:10px;padding:10px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;">Descargar TXT</button>' +
      '<button onclick="window.guardarResumenDelDia()" style="background:#1d4ed8;color:#fff;border:none;border-radius:10px;padding:10px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;">Guardar en Nube</button>';
    contenedor.appendChild(acciones);

    // ── Gráficos históricos ──────────────────────────────
    _renderGraficosVet(contenedor);

    listaDiv.appendChild(contenedor);
  } catch(e) {
    listaDiv.innerHTML = '<p style="color:#dc2626;font-weight:900;text-align:center;padding:16px;">Error: '+e.message+'</p>';
  }
};

// ─── GRÁFICOS VETERINARIA ─────────────────────────────────
async function _renderGraficosVet(contenedor) {
  try {
    const snap = await getDocs(collection(db, 'consultas'));
    const porMes = {}; // 'YYYY-MM' → { bruto, neto, atenciones }
    const porDoc = {}; // nombreDoc → { bruto, atenciones }
    snap.forEach(function(d) {
      const r = d.data();
      if (r.vacunaPagadaAnteriormente || r.esMuestra) return;
      // Fecha
      let mes = null;
      if (r.fecha && r.fecha.seconds) {
        const dt = new Date(r.fecha.seconds * 1000);
        mes = dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0');
      } else if (r.fechaSimple) {
        const p = r.fechaSimple.split('/');
        if (p.length === 3) mes = p[2] + '-' + p[1].padStart(2,'0');
      }
      if (!mes) return;
      const v = parseFloat(r.montoVenta||0);
      const ins = parseFloat(r.montoInsumos||0);
      if (!porMes[mes]) porMes[mes] = { bruto:0, neto:0, atenciones:0 };
      porMes[mes].bruto += v;
      porMes[mes].neto  += v - ins;
      porMes[mes].atenciones++;
      // Por doctor
      const nd = (r.doctor||'Sin doctor').trim();
      if (!porDoc[nd]) porDoc[nd] = { bruto:0, atenciones:0 };
      porDoc[nd].bruto += v;
      porDoc[nd].atenciones++;
    });

    const meses = Object.keys(porMes).sort().slice(-12);
    const labels = meses.map(function(m){ const p=m.split('-'); const mn=['','Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']; return mn[parseInt(p[1])]+' '+p[0].slice(2); });
    const valoresBruto = meses.map(m => porMes[m].bruto);
    const valoresNeto  = meses.map(m => porMes[m].neto);
    const maxVal = Math.max(...valoresBruto, 1);

    // Docs top 8
    const docsOrdenados = Object.entries(porDoc).sort((a,b) => b[1].bruto - a[1].bruto).slice(0,8);
    const maxDoc = Math.max(...docsOrdenados.map(d => d[1].bruto), 1);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-top:18px;border-top:2px solid #e2e8f0;padding-top:14px;background:#eff6ff;border-radius:14px;padding:14px;';

    const headerH = document.createElement('p');
    headerH.style.cssText = 'font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 10px 0;letter-spacing:.05em;';
    headerH.textContent = '📊 Histórico';
    wrap.appendChild(headerH);

    // ── Gráfico meses ──
    const tituloMes = document.createElement('p');
    tituloMes.style.cssText = 'font-size:9px;font-weight:900;color:#1e293b;margin:0 0 6px 0;text-transform:uppercase;';
    tituloMes.textContent = 'Ingresos por mes (últimos 12)';
    wrap.appendChild(tituloMes);

    const chartMes = document.createElement('div');
    chartMes.style.cssText = 'display:flex;align-items:flex-end;gap:3px;padding:0 2px;';
    meses.forEach(function(mes, i) {
      const pct = valoresBruto[i] / maxVal;
      const pctN = valoresNeto[i] / maxVal;
      const lbl = labels[i];
      const col = document.createElement('div');
      col.style.cssText = 'flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;';
      col.innerHTML =
        '<div style="width:100%;height:70px;display:flex;align-items:flex-end;gap:1px;">' +
          '<div title="Bruto $'+valoresBruto[i].toFixed(2)+'" style="flex:1;background:#1d4ed8;border-radius:3px 3px 0 0;height:'+Math.max(2,Math.round(pct*68))+'px;"></div>' +
          '<div title="Neto $'+valoresNeto[i].toFixed(2)+'" style="flex:1;background:#93c5fd;border-radius:3px 3px 0 0;height:'+Math.max(1,Math.round(pctN*68))+'px;"></div>' +
        '</div>' +
        '<span style="font-size:6px;color:#94a3b8;font-weight:700;text-align:center;line-height:1.2;white-space:nowrap;overflow:hidden;max-width:100%;">'+lbl.replace(' ','<br>')+'</span>';
      chartMes.appendChild(col);
    });
    wrap.appendChild(chartMes);

    // Leyenda meses
    const leyMes = document.createElement('div');
    leyMes.style.cssText = 'display:flex;gap:12px;margin:6px 0 14px 0;';
    leyMes.innerHTML =
      '<span style="font-size:8px;color:#1d4ed8;font-weight:900;">▮ Bruto</span>' +
      '<span style="font-size:8px;color:#93c5fd;font-weight:900;">▮ Neto</span>';
    wrap.appendChild(leyMes);

    // Mes estrella vet
    const idxMaxV = valoresBruto.indexOf(Math.max(...valoresBruto));
    const mejorMesV = document.createElement('p');
    mejorMesV.style.cssText = 'font-size:8px;color:#94a3b8;margin:0 0 12px 0;';
    mejorMesV.innerHTML = '🏆 Mejor mes: <b style="color:#1d4ed8;">'+labels[idxMaxV]+'</b> — $'+valoresBruto[idxMaxV].toFixed(2);
    wrap.appendChild(mejorMesV);

    // ── Gráfico doctores ──
    const titDoc = document.createElement('p');
    titDoc.style.cssText = 'font-size:9px;font-weight:900;color:#1e293b;margin:0 0 6px 0;text-transform:uppercase;';
    titDoc.textContent = 'Top doctores (ingresos históricos)';
    wrap.appendChild(titDoc);

    docsOrdenados.forEach(function(entry) {
      const nombre = entry[0];
      const data   = entry[1];
      const pct    = data.bruto / maxDoc;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:5px;';
      row.innerHTML =
        '<span style="font-size:9px;font-weight:900;color:#1e293b;width:72px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+nombre+'</span>' +
        '<div style="flex:1;background:#e2e8f0;border-radius:4px;height:14px;overflow:hidden;">' +
          '<div style="background:#1d4ed8;height:100%;border-radius:4px;width:'+Math.round(pct*100)+'%;"></div>' +
        '</div>' +
        '<span style="font-size:9px;font-weight:900;color:#1d4ed8;width:48px;text-align:right;font-family:monospace;">$'+data.bruto.toFixed(0)+'</span>' +
        '<span style="font-size:8px;color:#94a3b8;width:32px;text-align:right;">x'+data.atenciones+'</span>';
      wrap.appendChild(row);
    });

    contenedor.appendChild(wrap);
  } catch(e) { console.warn('[Charts VET]', e.message); }
}

// ─── GRÁFICOS PELUQUERÍA ──────────────────────────────────
async function _renderGraficosPelu(contenedor) {
  try {
    const snap = await getDocs(collection(db, 'servicios_estetica'));
    const porMes = {}; // 'YYYY-MM' → { bruto, neto }
    snap.forEach(function(d) {
      const r = d.data();
      let mes = null;
      if (r.fecha && r.fecha.seconds) {
        const dt = new Date(r.fecha.seconds * 1000);
        mes = dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0');
      } else if (r.fechaSimple) {
        const p = r.fechaSimple.split('/');
        if (p.length === 3) mes = p[2] + '-' + p[1].padStart(2,'0');
      }
      if (!mes) return;
      const v = parseFloat(r.precioTotal||0);
      const n = parseFloat(r.ingresoAvipet||0);
      if (!porMes[mes]) porMes[mes] = { bruto:0, neto:0, servicios:0 };
      porMes[mes].bruto += v;
      porMes[mes].neto  += n;
      porMes[mes].servicios++;
    });

    const meses = Object.keys(porMes).sort().slice(-12);
    if (!meses.length) return;
    const labels = meses.map(function(m){ const p=m.split('-'); const mn=['','Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']; return mn[parseInt(p[1])]+' '+p[0].slice(2); });
    const valoresBruto = meses.map(m => porMes[m].bruto);
    const valoresNeto  = meses.map(m => porMes[m].neto);
    const maxVal = Math.max(...valoresBruto, 1);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'padding:16px 12px;background:#faf5ff;border-radius:14px;margin:10px 0;';
    wrap.innerHTML = '<p style="font-size:9px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0 0 8px 0;letter-spacing:.05em;">📊 Histórico Peluquería — Ingresos por mes</p>';

    const chartMes = document.createElement('div');
    chartMes.style.cssText = 'display:flex;align-items:flex-end;gap:3px;padding:0 2px;';
    meses.forEach(function(mes, i) {
      const pct  = valoresBruto[i] / maxVal;
      const pctN = valoresNeto[i]  / maxVal;
      const lbl  = labels[i]; // e.g. "Jul 26"
      const col = document.createElement('div');
      col.style.cssText = 'flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;';
      col.innerHTML =
        '<div style="width:100%;height:70px;display:flex;align-items:flex-end;gap:1px;">' +
          '<div title="Bruto $'+valoresBruto[i].toFixed(2)+'" style="flex:1;background:#7c3aed;border-radius:3px 3px 0 0;height:'+Math.max(2,Math.round(pct*68))+'px;"></div>' +
          '<div title="Neto $'+valoresNeto[i].toFixed(2)+'" style="flex:1;background:#c4b5fd;border-radius:3px 3px 0 0;height:'+Math.max(1,Math.round(pctN*68))+'px;"></div>' +
        '</div>' +
        '<span style="font-size:6px;color:#94a3b8;font-weight:700;text-align:center;line-height:1.2;white-space:nowrap;overflow:hidden;max-width:100%;">'+lbl.replace(' ','<br>')+'</span>';
      chartMes.appendChild(col);
    });
    wrap.appendChild(chartMes);

    const leyPelu = document.createElement('div');
    leyPelu.style.cssText = 'display:flex;gap:12px;margin-top:6px;';
    leyPelu.innerHTML =
      '<span style="font-size:8px;color:#7c3aed;font-weight:900;">▮ Bruto</span>' +
      '<span style="font-size:8px;color:#c4b5fd;font-weight:900;">▮ Neto Avipet</span>';
    wrap.appendChild(leyPelu);

    // Mes estrella
    const idxMax = valoresBruto.indexOf(Math.max(...valoresBruto));
    const mejorMesP = document.createElement('p');
    mejorMesP.style.cssText = 'font-size:8px;color:#94a3b8;margin:6px 0 0 0;';
    mejorMesP.innerHTML = '🏆 Mejor mes: <b style="color:#7c3aed;">'+labels[idxMax]+'</b> — $'+valoresBruto[idxMax].toFixed(2);
    wrap.appendChild(mejorMesP);

    contenedor.appendChild(wrap);
  } catch(e) { console.warn('[Charts PELU]', e.message); }
}

// ─── DESCARGAR REPORTE TXT ───────────────────────────────
window.descargarReporte = () => {
  const r = _ultimoResumenVet;
  if (!r) { alert('Genera el reporte primero.'); return; }
  const hoy = new Date();
  const fechaStr = hoy.getDate() + '/' + (hoy.getMonth()+1) + '/' + hoy.getFullYear();
  const hora = hoy.toLocaleTimeString('es-VE', { hour:'2-digit', minute:'2-digit' });

  let txt = '========================================\n';
  txt += '        AVIPET — REPORTE VETERINARIA\n';
  txt += '========================================\n';
  txt += 'Periodo : ' + r.periodo + (r.filtroDoctor ? ' | Doctor: ' + r.filtroDoctor : '') + '\n';
  txt += 'Generado: ' + fechaStr + ' a las ' + hora + '\n';
  txt += '----------------------------------------\n';
  const casheaFeeTotal = r.casheaFeeTotal || 0;
  const netoReal = r.netoAvipet - casheaFeeTotal;
  txt += 'RESUMEN GLOBAL\n';
  txt += '  Bruto cobrado   : $' + r.brutoTotal.toFixed(2) + '\n';
  txt += '  Insumos gastados: $' + r.insumosTotal.toFixed(2) + '\n';
  txt += '  Comisiones doc. : $' + r.comisionTotal.toFixed(2) + '\n';
  if (casheaFeeTotal > 0) {
    txt += '  Fee Cashea -10% : -$' + casheaFeeTotal.toFixed(2) + '\n';
  }
  txt += '  NETO AVIPET     : $' + netoReal.toFixed(2) + '\n';
  txt += '----------------------------------------\n';
  txt += 'DESGLOSE POR DOCTOR\n';
  let totalDolares = 0, totalMovil = 0, totalCashea = 0, totalBrutoDoc = 0;
  Object.keys(r.porDoctor).sort().forEach(doc => {
    const g = r.porDoctor[doc];
    const casheaFeeDoc = g.casheaFeeDoc || 0;
    const comisionNeta = g.comision - casheaFeeDoc;
    const netoDoc = g.bruto - g.insumos - g.comision;
    totalBrutoDoc += g.bruto;
    txt += '\n  ' + doc.toUpperCase() + '\n';
    txt += '    Atenciones : ' + g.consultas.length + '\n';
    txt += '    Bruto      : $' + g.bruto.toFixed(2) + '\n';
    txt += '    Insumos    : $' + g.insumos.toFixed(2) + '\n';
    txt += '    Comision   : $' + g.comision.toFixed(2) + '\n';
    if (casheaFeeDoc > 0) {
      txt += '    Fee Cashea : -$' + casheaFeeDoc.toFixed(2) + ' (su 10% de $' + g.casheaFee.toFixed(2) + ' total)\n';
      txt += '    TOTAL DOC  : $' + comisionNeta.toFixed(2) + '\n';
    } else {
      txt += '    TOTAL DOC  : $' + g.comision.toFixed(2) + '\n';
    }
    txt += '    Neto Avipet: $' + netoDoc.toFixed(2) + '\n';
    if (g.formasPago) {
      const fp = g.formasPago;
      if (fp.dolares > 0)  { txt += '    Dolares    : $' + fp.dolares.toFixed(2) + '\n'; totalDolares += fp.dolares; }
      if (fp.movil > 0)    { txt += '    Pago Movil : $' + fp.movil.toFixed(2) + '\n';   totalMovil   += fp.movil;   }
      if (fp.mixto > 0)    { txt += '    Mixto      : $' + fp.mixto.toFixed(2) + ' ($' + (fp.mixtoUSD||0).toFixed(2) + ' USD + $' + (fp.mixtoBS||0).toFixed(2) + ' Bs)\n'; totalDolares += (fp.mixtoUSD||0); totalMovil += (fp.mixtoBS||0); }
      if (fp.cashea > 0)   {
        const fee = fp.cashea * _getCasheaFee();
        txt += '    Cashea     : $' + fp.cashea.toFixed(2) + ' (Bs)\n';
        txt += '    Fee Cashea : -$' + fee.toFixed(2) + ' (' + (_getCasheaFee()*100).toFixed(1) + '% s/precio)\n';
        txt += '    Neto Cashea: $' + (fp.cashea - fee).toFixed(2) + '\n';
        totalCashea += fp.cashea;
      }
    }
    const servicios = Object.entries(g.servicios).sort((a,b) => b[1].count - a[1].count);
    if (servicios.length) {
      txt += '    Servicios:\n';
      servicios.forEach(([nom, sd]) => { txt += '      - ' + nom + ' x' + sd.count + ' = $' + sd.total.toFixed(2) + '\n'; });
    }
  });
  txt += '\n========================================\n';
  txt += '              TOTALES COBRADOS\n';
  txt += '========================================\n';
  if (totalDolares > 0)  txt += '  Dolares (USD)  : $' + totalDolares.toFixed(2) + '\n';
  if (totalMovil > 0)    txt += '  Pago Movil (Bs): $' + totalMovil.toFixed(2) + '\n';
  if (totalCashea > 0) {
    const feeTotal = totalCashea * _getCasheaFee();
    txt += '  Cashea bruto   : $' + totalCashea.toFixed(2) + '\n';
    txt += '  Fee -' + (_getCasheaFee()*100).toFixed(1) + '%   : -$' + feeTotal.toFixed(2) + '\n';
    txt += '  Cashea neto    : $' + (totalCashea - feeTotal).toFixed(2) + '\n';
  }
  const totalBs = totalMovil + totalCashea;
  const totalBsNeto = totalMovil + totalCashea * 0.90;
  if (totalBs > 0) {
    txt += '  .........................\n';
    txt += '  TOTAL EN BS (NETO)  : $' + totalBsNeto.toFixed(2) + '\n';
  }
  if (totalDolares > 0) {
    txt += '  TOTAL EN USD        : $' + totalDolares.toFixed(2) + '\n';
  }
  const totalGeneral = totalDolares + totalBsNeto;
  txt += '  .........................\n';
  txt += '  TOTAL GENERAL       : $' + totalGeneral.toFixed(2) + '\n';
  txt += '\n========================================\n';
  txt += '           AVIPET — avipet.vercel.app\n';
  txt += '========================================\n';

  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'avipet_vet_' + fechaStr.replace(/\//g,'-') + '.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ─── GUARDAR RESUMEN EN NUBE ──────────────────────────────
window.guardarResumenDelDia = async () => {
  const r = _ultimoResumenVet;
  if (!r) { alert('Genera el reporte primero.'); return; }
  try {
    const hoy = new Date();
    const fechaSimple = hoy.getDate() + '/' + (hoy.getMonth()+1) + '/' + hoy.getFullYear();
    const docId = fechaSimple.replace(/\//g,'-') + '_vet_' + (r.filtroDoctor || 'todos').toLowerCase().replace(/\s+/g,'_');

    const doctoresResumen = {};
    Object.keys(r.porDoctor).forEach(d => {
      const g = r.porDoctor[d];
      doctoresResumen[d] = {
        atenciones: g.consultas.length,
        bruto: g.bruto,
        insumos: g.insumos,
        comision: g.comision,
        neto: g.bruto - g.insumos - g.comision,
        formasPago: g.formasPago || {},
        servicios: g.servicios
      };
    });

    await setDoc(doc(db, 'resumenes_diarios', docId), {
      tipo:         'veterinaria',
      periodo:      r.periodo,
      filtroDoctor: r.filtroDoctor || 'todos',
      fechaSimple,
      brutoTotal:   r.brutoTotal,
      insumosTotal: r.insumosTotal,
      comisionTotal:r.comisionTotal,
      netoAvipet:   r.netoAvipet,
      doctores:     doctoresResumen,
      guardadoEn:   serverTimestamp()
    });

    await Swal.fire({ icon:'success', title:'✅ Guardado en nube', text:'Resumen del ' + fechaSimple + ' guardado correctamente.', timer:2500, showConfirmButton:false });
  } catch(e) {
    Swal.fire({ icon:'error', title:'Error al guardar', text: e.message });
  }
};

// ─── DASHBOARD PELUQUERIA ─────────────────────────────────
window.mostrarDashboardPelu = async () => {
  _tabFinanzas = 'peluqueria';
  const listaDiv = document.getElementById('listaReporte');
  if (!listaDiv) return;
  listaDiv.innerHTML = '<p style="text-align:center;padding:16px;font-size:10px;font-weight:900;color:#94a3b8;">Cargando peluquería...</p>';

  try {
    const hoy = new Date();
    const fechas = [];
    const diaSemana = hoy.getDay();
    const diasDesdeElLunes = diaSemana === 0 ? 6 : diaSemana - 1;
    for (let i = diasDesdeElLunes; i >= 0; i--) {
      const d = new Date(hoy); d.setDate(hoy.getDate()-i);
      fechas.push(d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear());
    }

    const deudasEquipo = { peluquera:0, ayu1:0, ayuext:0 };
    const detDeudas    = { peluquera:[], ayu1:[], ayuext:[] };
    try {
      const snapD = await getDocs(collection(db, "deudas"));
      snapD.forEach(function(d){ const r=d.data(); if(r.estado!=='pagado'&&deudasEquipo.hasOwnProperty(r.personaId)){ deudasEquipo[r.personaId]+=parseFloat(r.monto||0); detDeudas[r.personaId].push({desc:r.descripcion||'---',monto:parseFloat(r.monto||0)}); } });
    } catch(e) {}

    const snap = await getDocs(collection(db,"servicios_estetica"));
    const servicios = [];
    snap.forEach(function(d){ const r=d.data(); if(fechas.includes(r.fechaSimple)) servicios.push({id:d.id,...r}); });
    servicios.sort(function(a,b){ return (a.fecha&&b.fecha)?(a.fecha.seconds||0)-(b.fecha.seconds||0):0; });

    listaDiv.innerHTML = '';
    const contenedor = document.createElement('div');
    _renderCabecera(contenedor, 'Peluquería', '#7c3aed');

    if (servicios.length === 0) {
      const vacio = document.createElement('p');
      vacio.style.cssText = 'text-align:center;color:#94a3b8;font-size:10px;font-weight:900;padding:20px;';
      vacio.textContent = 'Sin servicios esta semana';
      contenedor.appendChild(vacio);
      _renderGraficosPelu(contenedor);
      listaDiv.appendChild(contenedor);
      return;
    }

    let totalBruto=0, totalPelu=0, totalAyuExt=0, totalAvipet=0, pendiente=0, totalAdminMes=0;
    let perrosConAyu=0, perrosSinAyu=0;
    let totalPeluUSD=0, totalPeluBS=0, totalAvipetUSD=0, totalAvipetBS=0;
    let totalBrutoUSD=0, totalBrutoBS=0, totalBrutoCashea=0;
    let totalAyuExtUSD=0, totalAyuExtBS=0;
    let netoPeluReal=0, netoAvipetReal=0, netoAyuExtReal=0;
    let totalIvaPelu=0, totalCasheaPelu=0, totalIvaExt=0, totalCasheaExt=0, totalIvaAv=0, totalCasheaAv=0;
    let rows = '';

    servicios.forEach(function(r) {
      const precio=parseFloat(r.precioTotal||0), pagPelu=parseFloat(r.pagoPeluquera||0);
      const pagA1=parseFloat(r.pagoAyudante1||0), pagAx=parseFloat(r.pagoAyudanteExtra||0);
      const neto=parseFloat(r.ingresoAvipet||0), pagado=r.estatusPago==='pagado';
      const tieneA1=pagA1>0, modoPagoR=r.modoPago||'usd', esCashea=modoPagoR==='cashea';
      const ivaRec=parseFloat((precio-precio/1.16).toFixed(2));
      const casheaRec=esCashea?parseFloat((precio-precio/1.10).toFixed(2)):0;
      const netoPostIC=parseFloat((precio-ivaRec-casheaRec).toFixed(2));
      const adminAmtMes=parseFloat((netoPostIC-netoPostIC/1.12).toFixed(2));
      totalBruto+=precio; totalPelu+=pagPelu; totalAyuExt+=pagAx; totalAvipet+=neto; totalAdminMes+=adminAmtMes;
      if(!pagado) pendiente+=precio;
      if(tieneA1) perrosConAyu++; else perrosSinAyu++;
      const ratio=precio>0?1/precio:0;
      const peluIVA=parseFloat((ivaRec*(pagPelu*ratio)).toFixed(2));
      const axIVA=pagAx>0?parseFloat((ivaRec*(pagAx*ratio)).toFixed(2)):0;
      const avIVA=parseFloat((ivaRec-peluIVA-axIVA).toFixed(2));
      const peluCashea=esCashea?parseFloat((casheaRec*(pagPelu*ratio)).toFixed(2)):0;
      const axCashea=esCashea&&pagAx>0?parseFloat((casheaRec*(pagAx*ratio)).toFixed(2)):0;
      const avCashea=esCashea?parseFloat((casheaRec-peluCashea-axCashea).toFixed(2)):0;
      const peluNeto=parseFloat((pagPelu-peluIVA-peluCashea).toFixed(2));
      const axNeto=parseFloat((pagAx-axIVA-axCashea).toFixed(2));
      const avNeto=parseFloat((neto-avIVA-avCashea).toFixed(2));
      netoPeluReal+=peluNeto; netoAyuExtReal+=axNeto; netoAvipetReal+=avNeto;
      totalIvaPelu+=peluIVA; totalCasheaPelu+=peluCashea; totalIvaExt+=axIVA; totalCasheaExt+=axCashea; totalIvaAv+=avIVA; totalCasheaAv+=avCashea;
      if(modoPagoR==='bs'||esCashea){ totalPeluBS+=peluNeto; totalAvipetBS+=avNeto; totalBrutoBS+=precio; totalAyuExtBS+=axNeto; if(esCashea) totalBrutoCashea+=precio; }
      else if(modoPagoR==='mixto'){ totalPeluUSD+=peluNeto/2; totalPeluBS+=peluNeto/2; totalAvipetUSD+=avNeto/2; totalAvipetBS+=avNeto/2; totalBrutoUSD+=precio/2; totalBrutoBS+=precio/2; totalAyuExtUSD+=axNeto/2; totalAyuExtBS+=axNeto/2; }
      else { totalPeluUSD+=peluNeto; totalAvipetUSD+=avNeto; totalBrutoUSD+=precio; totalAyuExtUSD+=axNeto; }

      function _celdaPersona(bruto,r1label,r1,ivaAmt,casheaAmt,netoFinal,color){ let h='$'+bruto.toFixed(2); if(r1>0) h+=' −$'+r1.toFixed(2)+' ('+r1label+')'; h+='<br><span style="color:#92400e;font-size:7px;">−IVA $'+ivaAmt.toFixed(2)+'</span>'; if(casheaAmt>0) h+='<span style="color:#7c3aed;font-size:7px;"> −Cashea $'+casheaAmt.toFixed(2)+'</span>'; h+='<br><b style="font-size:9px;color:'+color+';">= $'+netoFinal.toFixed(2)+'</b>'; return '<td style="padding:4px 6px;text-align:center;color:'+color+';font-weight:700;font-size:8px;line-height:1.5;">'+h+'</td>'; }
      const adminAmt=parseFloat(r.cargoAdmin||0)||parseFloat((precio*0.12).toFixed(2));
      const colorEst=pagado?'#16a34a':'#dc2626';
      rows+='<tr style="border-bottom:1px solid #f1f5f9;font-size:9px;">';
      rows+='<td style="padding:4px 6px;color:#64748b;">'+(r.fechaSimple||'---')+'</td>';
      rows+='<td style="padding:4px 6px;font-weight:700;text-transform:uppercase;">'+(r.paciente||'---')+'</td>';
      rows+='<td style="padding:4px 6px;text-align:center;font-weight:700;">$'+precio.toFixed(2)+'</td>';
      rows+=_celdaPersona(pagPelu,tieneA1?'ayu':'',tieneA1?pagA1:0,peluIVA,peluCashea,peluNeto,'#7c3aed');
      rows+='<td style="padding:4px 6px;text-align:center;color:#2563eb;font-weight:700;">'+(tieneA1?'$'+pagA1.toFixed(2):'&mdash;')+'</td>';
      if(pagAx>0){ rows+=_celdaPersona(pagAx,'',0,axIVA,axCashea,axNeto,'#ea580c'); }
      else { rows+='<td style="padding:4px 6px;text-align:center;color:#ea580c;font-weight:700;">&mdash;</td>'; }
      let avHtml=''; if(adminAmt>0) avHtml+='<span style="color:#92400e;font-size:7px;">Admin $'+adminAmt.toFixed(2)+'</span><br>'; avHtml+='$'+neto.toFixed(2)+' (split)'; avHtml+='<br><span style="color:#92400e;font-size:7px;">−IVA $'+avIVA.toFixed(2)+'</span>'; if(avCashea>0) avHtml+='<span style="color:#7c3aed;font-size:7px;"> −Cashea $'+avCashea.toFixed(2)+'</span>'; avHtml+='<br><b style="font-size:9px;color:#16a34a;">= $'+(adminAmt+avNeto).toFixed(2)+'</b>'; rows+='<td style="padding:4px 6px;text-align:center;color:#16a34a;font-weight:700;font-size:8px;line-height:1.5;">'+avHtml+'</td>';
      var mpR=r.modoPago||'',lpR='PEND'; if(r.estatusPago==='pagado'){ if(mpR==='bs') lpR='$'+precio.toFixed(2)+' Bs'; else if(esCashea){ const f10=precio*_getCasheaFee(); lpR='$'+precio.toFixed(2)+' Bs<br><span style="color:#0f766e;font-size:7px;">Cashea -'+(_getCasheaFee()*100).toFixed(1)+'% = -$'+f10.toFixed(2)+'</span>'; } else if(mpR==='mixto') lpR='$'+(precio/2).toFixed(2)+' USD + $'+(precio/2).toFixed(2)+' Bs'; else lpR='$'+precio.toFixed(2)+' USD'; }
      rows+='<td style="padding:4px 6px;text-align:center;color:'+colorEst+';font-weight:900;font-size:8px;">'+lpR+'</td>';
      rows+='<td style="padding:4px 6px;text-align:center;display:flex;gap:4px;align-items:center;"><button onclick="window.editarRegistroPelu(\''+r.id+'\')" style="background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:8px;font-weight:900;cursor:pointer;white-space:nowrap;">Editar</button>'+(!pagado?'<button onclick="window.pagarRegistroPeluFinanzas(\''+r.id+'\',\''+(r.paciente||'').replace(/'/g,'')+'\','+precio+')" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:8px;font-weight:900;cursor:pointer;white-space:nowrap;">💰 Pagar</button>':'')+'</td>';
      rows+='</tr>';
    });

    const ayu1Total=perrosConAyu*2;
    const totalNetoPeluModal=totalPelu-ayu1Total-totalIvaPelu-totalCasheaPelu;
    const totalIvaGlobalMes=totalIvaPelu+totalIvaExt+totalIvaAv;
    const totalCasheaGlobalMes=totalCasheaPelu+totalCasheaExt+totalCasheaAv;
    const distribuibleMes=totalBruto-totalIvaGlobalMes-totalCasheaGlobalMes-totalAdminMes;
    const netoAvipetTotal=totalAdminMes+netoAvipetReal;
    var ayu1USD=0, ayu1BS=0;
    servicios.forEach(function(r2){ if(parseFloat(r2.pagoAyudante1||0)>0){ var mp=r2.modoPago||'usd'; if(mp==='bs'||mp==='cashea'){ ayu1BS+=2; } else if(mp==='mixto'){ ayu1USD+=1; ayu1BS+=1; } else { ayu1USD+=2; } } });
    var hayExtra=totalAyuExtUSD+totalAyuExtBS>0;
    const _tasa=parseFloat(window.tasaDolarHoy)||1;

    function _desglosDeuda(ganado_usd,ganado_bs,deuda,colorUSD,colorBS,personaId,netoUSDparaBS){
      const inputId='descDeuda_'+personaId, hayDeuda=deuda>0;
      const neto_bs=Math.max(0,ganado_bs-deuda);
      const bsLabel=netoUSDparaBS>0?'Bs '+(netoUSDparaBS*_tasa).toFixed(2)+' (tasa '+_tasa.toFixed(2)+')':'$'+neto_bs.toFixed(2);
      return '<div style="border-top:1px solid #fca5a5;margin-top:6px;padding-top:6px;background:#fef2f2;border-radius:8px;padding:8px;">'+
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><p style="font-size:8px;color:#dc2626;font-weight:900;margin:0;">'+(hayDeuda?'⚠️ Deuda: $'+deuda.toFixed(2):'➖ Descuento en tiquera')+'</p>'+(hayDeuda&&personaId?'<button onclick="window._abonarDeuda(\''+personaId+'\',parseFloat(document.getElementById(\''+inputId+'\').value||0))" style="background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:2px 7px;font-size:8px;font-weight:900;cursor:pointer;">Abonar</button>':'')+'</div>'+
        '<div style="display:flex;align-items:center;gap:6px;margin-bottom:'+(hayDeuda?'4':'0')+'px;"><p style="font-size:8px;color:#64748b;margin:0;white-space:nowrap;">Descontar ($):</p><input id="'+inputId+'" type="number" min="0" step="0.01" value="'+(hayDeuda?deuda.toFixed(2):'0')+'" style="flex:1;border:1.5px solid #fca5a5;border-radius:6px;padding:3px 6px;font-size:11px;font-weight:900;color:#dc2626;text-align:center;"></div>'+
        (hayDeuda?'<div style="background:#dc2626;border-radius:6px;padding:3px 6px;display:flex;justify-content:space-between;"><p style="font-size:8px;font-weight:900;color:#fff;margin:0;">Cobra en Bs:</p><p style="font-size:11px;font-weight:900;color:#fff;margin:0;">'+bsLabel+'</p></div>':'')+
      '</div>';
    }

    // Construir HTML del resumen
    let html = '';
    const _tasaActual=parseFloat(window.tasaDolarHoy)||1;
    html+='<div style="display:flex;align-items:center;justify-content:space-between;background:#f1f5f9;border-radius:8px;padding:5px 10px;margin-bottom:8px;"><span style="font-size:9px;color:#475569;">💱 Tasa del día: <b style="color:#0f172a;">'+_tasaActual.toFixed(2)+' Bs/$</b></span><button onclick="window.ajustarTasaDolar&&window.ajustarTasaDolar().then(()=>setTimeout(()=>window.mostrarDashboardPelu(),300));" style="background:#2563eb;color:#fff;border:none;border-radius:6px;padding:3px 10px;font-size:8px;font-weight:900;cursor:pointer;">Actualizar tasa</button></div>';
    html+='<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin-bottom:8px;">';
    html+='<p style="font-size:8px;font-weight:900;color:#94a3b8;text-transform:uppercase;margin:0 0 8px 0;letter-spacing:.05em;">Semana actual — '+servicios.length+' servicio'+(servicios.length!==1?'s':'')+' · Con ayu: '+perrosConAyu+' · Sin ayu: '+perrosSinAyu+'</p>';
    html+='<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:6px;">';
    html+='<div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0;">Bruto cobrado</p><p style="font-size:17px;font-weight:900;color:#1e293b;margin:2px 0;font-family:monospace;">$'+totalBruto.toFixed(2)+'</p></div>';
    html+='<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#b45309;text-transform:uppercase;margin:0;">−IVA 16% ÷1.16</p><p style="font-size:17px;font-weight:900;color:#b45309;margin:2px 0;font-family:monospace;">−$'+totalIvaGlobalMes.toFixed(2)+'</p></div>';
    html+='<div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0;">−Cashea 10% ÷1.10</p><p style="font-size:17px;font-weight:900;color:#7c3aed;margin:2px 0;font-family:monospace;">−$'+totalCasheaGlobalMes.toFixed(2)+'</p></div>';
    html+='</div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">';
    html+='<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#ea580c;text-transform:uppercase;margin:0;">−12% Admin</p><p style="font-size:17px;font-weight:900;color:#ea580c;margin:2px 0;font-family:monospace;">−$'+totalAdminMes.toFixed(2)+'</p></div>';
    html+='<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#2563eb;text-transform:uppercase;margin:0;">Distribuible</p><p style="font-size:17px;font-weight:900;color:#2563eb;margin:2px 0;font-family:monospace;">$'+distribuibleMes.toFixed(2)+'</p></div>';
    html+='<div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:8px;padding:8px;text-align:center;"><p style="font-size:7px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0;">Pendiente</p><p style="font-size:17px;font-weight:900;color:#dc2626;margin:2px 0;font-family:monospace;">$'+pendiente.toFixed(2)+'</p></div>';
    html+='</div></div>';

    html+='<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 6px 0;letter-spacing:.05em;">Distribución del equipo</p>';
    html+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">';
    html+='<div style="background:#f5f3ff;border-radius:12px;padding:10px;"><p style="font-size:8px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0 0 4px 0;">Miguelina</p>';
    if(totalPeluUSD>0&&totalPeluBS>0){ html+='<p style="font-size:18px;font-weight:900;color:#7c3aed;margin:2px 0;">$'+totalPeluUSD.toFixed(2)+' USD</p><p style="font-size:15px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalPeluBS.toFixed(2)+' en Bs</p>'; }
    else if(totalPeluBS>0){ html+='<p style="font-size:18px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalNetoPeluModal.toFixed(2)+' en Bs</p>'; }
    else { html+='<p style="font-size:18px;font-weight:900;color:#7c3aed;margin:2px 0;">$'+totalNetoPeluModal.toFixed(2)+' USD</p>'; }
    html+='<div style="margin-top:6px;padding-top:6px;border-top:1px solid #ddd6fe;"><p style="font-size:8px;color:#64748b;margin:1px 0;">Split bruto: <b>$'+totalPelu.toFixed(2)+'</b></p>';
    if(perrosConAyu>0) html+='<p style="font-size:8px;color:#92400e;margin:1px 0;">−Ayudante x'+perrosConAyu+': <b>−$'+ayu1Total.toFixed(2)+'</b></p>';
    if(totalIvaPelu>0) html+='<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA: <b>−$'+totalIvaPelu.toFixed(2)+'</b></p>';
    if(totalCasheaPelu>0) html+='<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea: <b>−$'+totalCasheaPelu.toFixed(2)+'</b></p>';
    html+='<p style="font-size:9px;font-weight:900;color:#7c3aed;margin:3px 0 0 0;">Neto: <b>$'+totalNetoPeluModal.toFixed(2)+'</b></p></div>';
    html+=_desglosDeuda(totalPeluUSD,totalPeluBS,deudasEquipo['peluquera']||0,'#7c3aed','#92400e','peluquera',totalNetoPeluModal);
    html+='<button onclick="(function(){var d=window._peluPrintData.miguelina;var el=document.getElementById(\'descDeuda_peluquera\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Miguelina\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#7c3aed;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Miguelina</button></div>';
    html+='<div style="background:#f0fdf4;border-radius:12px;padding:10px;"><p style="font-size:8px;font-weight:900;color:#16a34a;text-transform:uppercase;margin:0 0 4px 0;">Avipet</p><p style="font-size:18px;font-weight:900;color:#16a34a;margin:2px 0;">$'+netoAvipetTotal.toFixed(2)+' USD</p><div style="margin-top:6px;padding-top:6px;border-top:1px solid #bbf7d0;"><p style="font-size:8px;color:#15803d;margin:1px 0;">+12% Admin: <b>$'+totalAdminMes.toFixed(2)+'</b></p><p style="font-size:8px;color:#64748b;margin:1px 0;">Split bruto: <b>$'+totalAvipet.toFixed(2)+'</b></p>';
    if(totalIvaAv>0) html+='<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA: <b>−$'+totalIvaAv.toFixed(2)+'</b></p>';
    if(totalCasheaAv>0) html+='<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea: <b>−$'+totalCasheaAv.toFixed(2)+'</b></p>';
    html+='</div></div></div>';

    html+='<div style="display:grid;grid-template-columns:'+(hayExtra?'1fr 1fr':'1fr')+';gap:6px;margin-bottom:6px;">';
    html+='<div style="background:#eff6ff;border-radius:10px;padding:8px;"><p style="font-size:8px;font-weight:900;color:#2563eb;text-transform:uppercase;margin:0;">Adriani (ayudante)</p><p style="font-size:8px;color:#94a3b8;margin:2px 0 4px 0;">'+perrosConAyu+' mascota'+(perrosConAyu!==1?'s':'')+' × $2 · sin IVA</p>';
    if(ayu1USD>0&&ayu1BS>0){ html+='<p style="font-size:16px;font-weight:900;color:#2563eb;margin:2px 0;">$'+ayu1USD.toFixed(2)+' USD</p><p style="font-size:14px;font-weight:900;color:#92400e;margin:2px 0;">$'+ayu1BS.toFixed(2)+' Bs</p>'; }
    else if(ayu1BS>0){ html+='<p style="font-size:16px;font-weight:900;color:#92400e;margin:2px 0;">$'+ayu1BS.toFixed(2)+' Bs</p>'; }
    else { html+='<p style="font-size:16px;font-weight:900;color:#2563eb;margin:2px 0;">$'+ayu1USD.toFixed(2)+' USD</p>'; }
    html+=_desglosDeuda(ayu1USD,ayu1BS,deudasEquipo['ayu1']||0,'#2563eb','#92400e','ayu1');
    html+='<button onclick="(function(){var d=window._peluPrintData.adriani;var el=document.getElementById(\'descDeuda_ayu1\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Adriani\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Adriani</button></div>';
    if(hayExtra){
      const totalNetoExtModal=totalAyuExt-totalIvaExt-totalCasheaExt;
      html+='<div style="background:#fff7ed;border-radius:10px;padding:8px;border:2px solid #fed7aa;"><p style="font-size:8px;font-weight:900;color:#ea580c;text-transform:uppercase;margin:0;">Daniel (extra)</p>';
      if(totalAyuExtUSD>0&&totalAyuExtBS>0){ html+='<p style="font-size:18px;font-weight:900;color:#ea580c;margin:2px 0;">$'+totalAyuExtUSD.toFixed(2)+' USD</p><p style="font-size:15px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalAyuExtBS.toFixed(2)+' en Bs</p>'; }
      else if(totalAyuExtBS>0){ html+='<p style="font-size:18px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalAyuExtBS.toFixed(2)+' en Bs</p>'; }
      else { html+='<p style="font-size:18px;font-weight:900;color:#ea580c;margin:2px 0;">$'+totalNetoExtModal.toFixed(2)+' USD</p>'; }
      html+='<div style="margin-top:6px;padding-top:6px;border-top:1px solid #fed7aa;">';
      if(totalIvaExt>0) html+='<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA: <b>−$'+totalIvaExt.toFixed(2)+'</b></p>';
      if(totalCasheaExt>0) html+='<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea: <b>−$'+totalCasheaExt.toFixed(2)+'</b></p>';
      html+='</div>';
      html+=_desglosDeuda(totalAyuExtUSD,totalAyuExtBS,deudasEquipo['ayuext']||0,'#ea580c','#92400e','ayuext');
      html+='<button onclick="(function(){var d=window._peluPrintData.daniel;var el=document.getElementById(\'descDeuda_ayuext\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Daniel (Extra)\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#ea580c;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Daniel</button></div>';
    }
    html+='</div>';

    // Cobros en monedas
    const totalBsBruto=totalBrutoBS-totalBrutoCashea;
    html+='<div style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:7px 10px;margin-bottom:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;"><p style="font-size:7px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0;flex:0 0 auto;">Cobros:</p>';
    if(totalBrutoUSD>0) html+='<p style="font-size:12px;font-weight:900;color:#16a34a;margin:0;">💵 $'+totalBrutoUSD.toFixed(2)+' USD</p>';
    if(totalBsBruto>0) html+='<p style="font-size:12px;font-weight:900;color:#b45309;margin:0;">🪙 $'+totalBsBruto.toFixed(2)+' Bs</p>';
    if(totalBrutoCashea>0){const fc=totalBrutoCashea*_getCasheaFee();html+='<p style="font-size:12px;font-weight:900;color:#0891b2;margin:0;">🟣 $'+totalBrutoCashea.toFixed(2)+' Cashea <span style="font-size:8px;color:#64748b;">(−'+(_getCasheaFee()*100).toFixed(1)+'% = −$'+fc.toFixed(2)+')</span></p>';}
    html+='</div>';

    // Tabla detallada
    html+='<div style="overflow-x:auto;margin-bottom:10px;"><table style="width:100%;border-collapse:collapse;min-width:500px;">';
    html+='<thead><tr style="background:#1e293b;color:#fff;font-size:8px;text-transform:uppercase;">';
    html+='<th style="padding:5px 6px;text-align:left;">Fecha</th><th style="padding:5px 6px;text-align:left;">Mascota</th><th style="padding:5px 6px;text-align:center;">Precio</th><th style="padding:5px 6px;text-align:center;">Miguelina</th><th style="padding:5px 6px;text-align:center;">Ayu1</th><th style="padding:5px 6px;text-align:center;color:#fed7aa;">Extra</th><th style="padding:5px 6px;text-align:center;">Avipet</th><th style="padding:5px 6px;text-align:center;">Pago</th><th style="padding:5px 6px;text-align:center;"></th></tr></thead>';
    html+='<tbody>'+rows+'</tbody></table></div>';

    // Deudas
    const hayDeudas=deudasEquipo.peluquera>0||deudasEquipo.ayu1>0||deudasEquipo.ayuext>0;
    if(hayDeudas){
      html+='<div style="margin-top:10px;border-top:2px solid #fca5a5;padding-top:10px;"><p style="font-size:9px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0 0 6px 0;">Deudas pendientes del equipo</p>';
      [{pid:'peluquera',nombre:'Miguelina',color:'#7c3aed',bg:'#faf5ff'},{pid:'ayu1',nombre:'Adriani',color:'#2563eb',bg:'#eff6ff'},{pid:'ayuext',nombre:'Daniel',color:'#ea580c',bg:'#fff7ed'}].forEach(function(n){
        if(deudasEquipo[n.pid]>0){ html+='<div style="background:'+n.bg+';border:2px solid #fca5a5;border-radius:10px;padding:8px 12px;margin-bottom:6px;"><div style="display:flex;justify-content:space-between;align-items:center;"><p style="font-size:10px;font-weight:900;color:'+n.color+';margin:0;">'+n.nombre+'</p><p style="font-size:14px;font-weight:900;color:#dc2626;margin:0;">Debe: $'+deudasEquipo[n.pid].toFixed(2)+'</p></div>'; detDeudas[n.pid].forEach(function(d){ html+='<p style="font-size:9px;color:#64748b;margin:2px 0 0 0;">- '+d.desc+': $'+d.monto.toFixed(2)+'</p>'; }); html+='</div>'; }
      });
      html+='</div>';
    }

    window._peluPrintData = {
      miguelina:{ neto:totalNetoPeluModal, desglose:[{label:'Split bruto',val:'$'+totalPelu.toFixed(2)},...(perrosConAyu>0?[{label:'-Ayudante x'+perrosConAyu,val:'-$'+(perrosConAyu*2).toFixed(2)}]:[]),...(totalIvaPelu>0?[{label:'-IVA prop.',val:'-$'+totalIvaPelu.toFixed(2)}]:[]),...(totalCasheaPelu>0?[{label:'-Cashea 10%',val:'-$'+totalCasheaPelu.toFixed(2)}]:[])] },
      adriani:perrosConAyu>0?{ neto:ayu1USD+ayu1BS, desglose:[{label:'Mascotas x $2',val:perrosConAyu+' × $2'}] }:null,
      daniel:hayExtra?{ neto:totalAyuExt-totalIvaExt-totalCasheaExt, desglose:[{label:'Split bruto',val:'$'+totalAyuExt.toFixed(2)},...(totalIvaExt>0?[{label:'-IVA prop.',val:'-$'+totalIvaExt.toFixed(2)}]:[]),...(totalCasheaExt>0?[{label:'-Cashea 10%',val:'-$'+totalCasheaExt.toFixed(2)}]:[])] }:null,
    };

    const resDiv = document.createElement('div');
    resDiv.innerHTML = html;
    contenedor.appendChild(resDiv);

    // Gráficos históricos al final
    _renderGraficosPelu(contenedor);
    listaDiv.appendChild(contenedor);

  } catch(e) {
    listaDiv.innerHTML = '<p style="color:#dc2626;font-weight:900;text-align:center;padding:16px;">Error: '+e.message+'</p>';
  }

  // — código del dashboard anterior sigue abajo (no se ejecuta) —
  const listaDiv = document.getElementById('listaReporte');
  if (!listaDiv) return;
  listaDiv.innerHTML = '<p style="text-align:center;padding:16px;font-size:10px;font-weight:900;color:#94a3b8;">Cargando '+_labelPeriodo()+'...</p>';

  try {
    const fechas = _getFechasRango();
    const snap = await getDocs(collection(db, "servicios_estetica"));
    const servicios = [];
    snap.forEach(function(d){ const r=d.data(); if(fechas.includes(r.fechaSimple)) servicios.push({id:d.id,...r}); });
    servicios.sort(function(a,b){ return (b.fecha&&a.fecha)?(b.fecha.seconds||0)-(a.fecha.seconds||0):0; });

    // Consultar deudas pendientes del equipo peluqueria
    const deudasEquipo = { peluquera:0, ayu1:0, ayuext:0 };
    try {
      const snapD = await getDocs(collection(db, "deudas"));
      snapD.forEach(function(d){
        const r = d.data();
        if (r.estado !== 'pagado' && deudasEquipo.hasOwnProperty(r.personaId)) {
          deudasEquipo[r.personaId] += parseFloat(r.monto||0);
        }
      });
    } catch(e) { console.warn('[Finanzas] Error cargando deudas:', e.message); }

    listaDiv.innerHTML = '';
    const contenedor = document.createElement('div');

    _renderCabecera(contenedor, 'Peluqueria', '#7c3aed');

    // Calcular totales
    let bruto=0, pPelu=0, pAyu1=0, pAyuExt=0, neto=0, pendiente=0, totalAdmin=0;
    let cobradoUSD=0, cobradoBS=0, ayuUSD=0, ayuBS=0;
    let perrosConAyu=0;
    // Fees Cashea e IVA por persona
    let casheaFeePeluquera=0, casheaFeeAyuExt=0, casheaFeeAvipetPelu=0;
    let ivaFeePeluquera=0, ivaFeeAyuExt=0, ivaFeeAvipetPelu=0;
    const fpPeluTotales = { dolares:0, movil:0, cashea:0, otro:0 };
    servicios.forEach(function(r){
      const precio=parseFloat(r.precioTotal||0);
      const pa=parseFloat(r.pagoPeluquera||0);
      const a1=parseFloat(r.pagoAyudante1||0);
      const ax=parseFloat(r.pagoAyudanteExtra||0);
      const n=parseFloat(r.ingresoAvipet||0);
      const ca=parseFloat(r.cargoAdmin||0) || parseFloat((precio*0.12).toFixed(2));
      bruto+=precio; pPelu+=pa; pAyu1+=a1; pAyuExt+=ax; neto+=n; totalAdmin+=ca;
      // IVA 16% extraído (÷1.16) — aplica a peluquera, avipet split y ayu. extra (no a ayu. principal ni a cargo admin)
      ivaFeePeluquera  += pa - (pa / (1 + IVA_PELU));
      ivaFeeAyuExt     += ax - (ax / (1 + IVA_PELU));
      ivaFeeAvipetPelu += n  - (n  / (1 + IVA_PELU));
      // Acumular por forma de pago + fees Cashea
      const fp = r.formaPago || 'otro';
      if (fp === 'dolares') fpPeluTotales.dolares += precio;
      else if (fp === 'movil') fpPeluTotales.movil += precio;
      else if (fp === 'cashea') {
        fpPeluTotales.cashea += precio;
        casheaFeePeluquera  += pa * _getCasheaFee();
        // Ayudante principal (ayu1) no se le descuenta Cashea ni IVA
        casheaFeeAyuExt     += ax * _getCasheaFee();
        casheaFeeAvipetPelu += n  * _getCasheaFee();
      }
      else fpPeluTotales.otro += precio;

      if(r.estatusPago==='pagado'){
        const usd=parseFloat(r.montoPagadoUSD||0);
        const bs=parseFloat(r.montoPagadoBS||0);
        if(r.modoPago==='bs'){ cobradoBS+=bs; }
        else if(r.modoPago==='mixto'){ cobradoUSD+=usd||0; cobradoBS+=bs||0; if(!usd&&!bs){ cobradoUSD+=precio; } }
        else if(r.modoPago==='cashea'){ cobradoBS+=bs||precio; }
        else { cobradoUSD+=usd||precio; }
      } else { pendiente+=precio; }
      if(a1>0) perrosConAyu++;
    });
    const casheaFeePeluTotal = casheaFeePeluquera + casheaFeeAyuExt + casheaFeeAvipetPelu;
    const ivaFeePeluTotal    = ivaFeePeluquera + ivaFeeAyuExt + ivaFeeAvipetPelu;
    const distribuible       = bruto - totalAdmin;
    // Avipet total = admin + split neto (después de IVA y Cashea de su parte)
    const netoAvipetSplit    = neto - ivaFeeAvipetPelu - casheaFeeAvipetPelu;
    const netoAvipetPelu     = totalAdmin + netoAvipetSplit;
    const pPeluAjustado      = pPelu  - ivaFeePeluquera - casheaFeePeluquera;
    const pAyuExtAjustado    = pAyuExt - ivaFeeAyuExt  - casheaFeeAyuExt;
    const pagoAyu1Real = perrosConAyu * 2;
    const totalCobrado = cobradoUSD + cobradoBS;
    const porcUSD = totalCobrado > 0 ? cobradoUSD / totalCobrado : 1;
    ayuUSD = parseFloat((pagoAyu1Real * porcUSD).toFixed(2));
    ayuBS  = parseFloat((pagoAyu1Real * (1 - porcUSD)).toFixed(2));

    // ── SECCIÓN 1: Bruto + desglose global ──────────────────────────────────
    const fila1 = document.createElement('div');
    fila1.style.cssText = 'margin-bottom:8px;';
    fila1.innerHTML =
      // Fila superior: BRUTO | 12% ADMIN | DISTRIBUIBLE
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:6px;">' +
        _tarjeta('Bruto Semana', '$'+bruto.toFixed(2), '#0f172a', '#f8fafc', servicios.length+' servicio'+(servicios.length!==1?'s':'')) +
        _tarjeta('12% Admin', '−$'+totalAdmin.toFixed(2), '#fef3c7', '#92400e', 'retiene Avipet') +
        _tarjeta('Distribuible', '$'+distribuible.toFixed(2), '#eff6ff', '#1d4ed8', 'base para split') +
      '</div>' +
      // Fila inferior: PENDIENTE | NETO AVIPET TOTAL
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
        _tarjeta('Pendiente', '$'+pendiente.toFixed(2), '#fef2f2', '#dc2626', 'sin cobrar') +
        _tarjeta('Neto Avipet', '$'+netoAvipetPelu.toFixed(2), '#f0fdf4', '#16a34a',
          'Admin $'+totalAdmin.toFixed(2)+' + split $'+netoAvipetSplit.toFixed(2)+(ivaFeeAvipetPelu>0?' −IVA $'+ivaFeeAvipetPelu.toFixed(2):'')) +
      '</div>';
    contenedor.appendChild(fila1);

    // ── IVA 16% ─────────────────────────────────────────────────────────────
    if (ivaFeePeluTotal > 0) {
      const filaIva = document.createElement('div');
      filaIva.style.cssText = 'background:#fef9c3;border:1.5px solid #fde68a;border-radius:10px;padding:8px 12px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;';
      filaIva.innerHTML =
        '<div>' +
          '<p style="font-size:8px;font-weight:900;color:#92400e;text-transform:uppercase;margin:0;">🧾 IVA 16% extraído (÷1.16)</p>' +
          '<p style="font-size:8px;color:#94a3b8;margin:2px 0 0 0;">Sobre split neto. Ayu. principal y cargo admin exonerados.</p>' +
          '<p style="font-size:8px;color:#94a3b8;margin:1px 0 0 0;">Pelu: −$'+ivaFeePeluquera.toFixed(2)+(ivaFeeAyuExt>0?' · Extra: −$'+ivaFeeAyuExt.toFixed(2):'')+' · Avipet: −$'+ivaFeeAvipetPelu.toFixed(2)+'</p>' +
        '</div>' +
        '<p style="font-size:18px;font-weight:900;color:#92400e;font-family:monospace;margin:0;white-space:nowrap;">−$'+ivaFeePeluTotal.toFixed(2)+'</p>';
      contenedor.appendChild(filaIva);
    }

    // ── Cashea (compacto, solo si aplica) ────────────────────────────────────
    if (casheaFeePeluTotal > 0) {
      const filaCasheaPelu = document.createElement('div');
      filaCasheaPelu.style.cssText = 'background:#faf5ff;border:1.5px solid #e9d5ff;border-radius:10px;padding:8px 12px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;';
      filaCasheaPelu.innerHTML =
        '<div>' +
          '<p style="font-size:8px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0;">🟣 Comisión Cashea ('+(_getCasheaFee()*100).toFixed(1)+'%) — compartida</p>' +
          '<p style="font-size:8px;color:#94a3b8;margin:2px 0 0 0;">Cada quien paga el 10% de su parte. Ayu. principal no aplica.</p>' +
        '</div>' +
        '<p style="font-size:18px;font-weight:900;color:#7c3aed;font-family:monospace;margin:0;white-space:nowrap;">-$'+casheaFeePeluTotal.toFixed(2)+'</p>';
      contenedor.appendChild(filaCasheaPelu);
    }

    // ── Cobros: caja + formas de pago en una sola tarjeta ────────────────────
    const cobrosDiv = document.createElement('div');
    cobrosDiv.style.cssText = 'background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px;';
    let cobrosHTML = '<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 8px 0;letter-spacing:.05em;">Cobros recibidos</p>';
    cobrosHTML += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:'+(fpPeluTotales.movil>0||fpPeluTotales.cashea>0?'8':'0')+'px;">';
    cobrosHTML += '<div style="text-align:center;background:#f0fdf4;border-radius:8px;padding:6px;">' +
      '<p style="font-size:8px;color:#16a34a;font-weight:700;margin:0;">💵 USD</p>' +
      '<p style="font-size:18px;font-weight:900;color:#16a34a;margin:0;font-family:monospace;">$'+cobradoUSD.toFixed(2)+'</p>' +
    '</div>';
    cobrosHTML += '<div style="text-align:center;background:#fffbeb;border-radius:8px;padding:6px;">' +
      '<p style="font-size:8px;color:#92400e;font-weight:700;margin:0;">🪙 Bolívares</p>' +
      '<p style="font-size:18px;font-weight:900;color:#92400e;margin:0;font-family:monospace;">Bs '+cobradoBS.toFixed(2)+'</p>' +
    '</div>';
    cobrosHTML += '</div>';
    const fpItems = [
      { label:'📲 Pago Móvil / Tarjeta', val: fpPeluTotales.movil, color:'#1d4ed8', bg:'#eff6ff' },
      { label:'🟣 Cashea', val: fpPeluTotales.cashea, color:'#7c3aed', bg:'#faf5ff' },
      { label:'💵 Dólares', val: fpPeluTotales.dolares, color:'#15803d', bg:'#f0fdf4' },
      { label:'Sin registro', val: fpPeluTotales.otro, color:'#64748b', bg:'#f1f5f9' },
    ].filter(function(x){ return x.val > 0; });
    if (fpItems.length > 0) {
      cobrosHTML += '<div style="display:flex;gap:6px;flex-wrap:wrap;">';
      fpItems.forEach(function(item) {
        cobrosHTML += '<div style="background:'+item.bg+';border-radius:8px;padding:5px 10px;">' +
          '<p style="font-size:8px;font-weight:700;color:'+item.color+';margin:0;">'+item.label+'</p>' +
          '<p style="font-size:13px;font-weight:900;color:'+item.color+';margin:0;font-family:monospace;">$'+item.val.toFixed(2)+'</p>' +
        '</div>';
      });
      cobrosHTML += '</div>';
    }
    cobrosDiv.innerHTML = cobrosHTML;
    contenedor.appendChild(cobrosDiv);

    // Fila 3 — peluquera con nota de deuda si aplica
    const deudaPelu = deudasEquipo['peluquera'];
    const deudaAyu1 = deudasEquipo['ayu1'];
    const deudaAyuExt = deudasEquipo['ayuext'];

    function _tarjetaConDeuda(label, valor, bg, colorVal, sub, deuda) {
      const montoNum = parseFloat(valor.replace('$','')) || 0;
      const neto = Math.max(0, montoNum - deuda);
      const alertaHtml = deuda > 0
        ? '<div style="border-top:1px solid #fca5a5;margin-top:6px;padding-top:6px;">' +
            '<div style="display:flex;justify-content:space-between;margin-bottom:2px;">' +
              '<p style="font-size:8px;color:#64748b;margin:0;">Gano:</p>' +
              '<p style="font-size:8px;font-weight:900;color:'+colorVal+';margin:0;">'+valor+'</p>' +
            '</div>' +
            '<div style="display:flex;justify-content:space-between;margin-bottom:2px;">' +
              '<p style="font-size:8px;color:#dc2626;margin:0;">Debe:</p>' +
              '<p style="font-size:8px;font-weight:900;color:#dc2626;margin:0;">-$'+deuda.toFixed(2)+'</p>' +
            '</div>' +
            '<div style="background:#dc2626;border-radius:6px;padding:3px 6px;display:flex;justify-content:space-between;">' +
              '<p style="font-size:8px;font-weight:900;color:#fff;margin:0;">Cobra:</p>' +
              '<p style="font-size:10px;font-weight:900;color:#fff;margin:0;">$'+neto.toFixed(2)+'</p>' +
            '</div>' +
          '</div>'
        : '';
      return '<div style="background:'+bg+';border-radius:12px;padding:10px;text-align:center;border:'+(deuda>0?'2px solid #fca5a5':'1px solid transparent')+';">' +
        '<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 2px 0;">'+label+'</p>' +
        '<p style="font-size:18px;font-weight:900;color:'+(deuda>0?'#94a3b8':colorVal)+';margin:0;font-family:monospace;'+(deuda>0?'text-decoration:line-through;':'')+'">'+valor+'</p>' +
        (sub ? '<p style="font-size:8px;color:#94a3b8;margin:2px 0 0 0;">'+sub+'</p>' : '') +
        alertaHtml +
      '</div>';
    }

    // ── Equipo: header + Miguelina & Ayu. Extra + Ayudante Principal ─────────
    const equipoDiv = document.createElement('div');
    equipoDiv.style.cssText = 'background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px;';

    // Header equipo
    equipoDiv.innerHTML = '<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 8px 0;letter-spacing:.05em;">Distribución del equipo</p>';

    // Fila Miguelina + Ayu. Extra (2 cols)
    const fila3 = document.createElement('div');
    fila3.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;';
    fila3.innerHTML =
      _tarjetaConDeuda('Miguelina', '$'+pPeluAjustado.toFixed(2), '#faf5ff', '#7c3aed',
        'split $'+pPelu.toFixed(2)+(ivaFeePeluquera>0?' −IVA $'+ivaFeePeluquera.toFixed(2):'')+(casheaFeePeluquera>0?' −Cashea $'+casheaFeePeluquera.toFixed(2):''), deudaPelu) +
      _tarjetaConDeuda('Avipet Split', '$'+netoAvipetSplit.toFixed(2), '#f0fdf4', '#16a34a',
        'split $'+neto.toFixed(2)+(ivaFeeAvipetPelu>0?' −IVA $'+ivaFeeAvipetPelu.toFixed(2):'')+(casheaFeeAvipetPelu>0?' −Cashea $'+casheaFeeAvipetPelu.toFixed(2):''), 0);
    equipoDiv.appendChild(fila3);

    // Ayudante principal
    const hayDeudaAyu1 = deudaAyu1 > 0;
    const ayu1Div = document.createElement('div');
    ayu1Div.style.cssText = 'background:#eff6ff;border-radius:10px;padding:10px;border:'+(hayDeudaAyu1?'2px solid #dc2626':'1px solid #bfdbfe')+';';
    ayu1Div.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
        '<p style="font-size:8px;font-weight:900;color:#2563eb;text-transform:uppercase;margin:0;">Ayudante Principal</p>' +
        '<p style="font-size:8px;color:#94a3b8;margin:0;">'+perrosConAyu+' perro'+(perrosConAyu!==1?'s':'')+' · '+perrosConAyu+' × $1 × 2</p>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">' +
        '<div style="text-align:center;">' +
          '<p style="font-size:8px;color:#94a3b8;margin:0;">Total</p>' +
          '<p style="font-size:20px;font-weight:900;color:#2563eb;margin:0;font-family:monospace;">$'+pagoAyu1Real.toFixed(2)+'</p>' +
        '</div>' +
        '<div style="text-align:center;">' +
          '<p style="font-size:8px;color:#94a3b8;margin:0;">En USD</p>' +
          '<p style="font-size:20px;font-weight:900;color:#16a34a;margin:0;font-family:monospace;">$'+ayuUSD.toFixed(2)+'</p>' +
        '</div>' +
        '<div style="text-align:center;">' +
          '<p style="font-size:8px;color:#94a3b8;margin:0;">En Bs</p>' +
          '<p style="font-size:20px;font-weight:900;color:#92400e;margin:0;font-family:monospace;">Bs '+ayuBS.toFixed(2)+'</p>' +
        '</div>' +
      '</div>' +
      (hayDeudaAyu1 ?
        '<div style="background:#dc2626;border-radius:8px;padding:6px 10px;margin-top:8px;text-align:center;">' +
          '<p style="font-size:9px;font-weight:900;color:#fff;margin:0;">DEUDA PENDIENTE: $'+deudaAyu1.toFixed(2)+'</p>' +
        '</div>' : '');
    equipoDiv.appendChild(ayu1Div);
    contenedor.appendChild(equipoDiv);

    // Botones accion
    const acciones = document.createElement('div');
    acciones.style.cssText = 'display:grid;grid-template-columns:1fr;gap:6px;margin-bottom:14px;';
    acciones.innerHTML =
      '<button onclick="_llamarFuncion(\'verResumenSemanalPelu\')" style="background:#7c3aed;color:#fff;border:none;border-radius:10px;padding:10px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;">Resumen Semanal</button>';
    contenedor.appendChild(acciones);

    // Lista detalle
    if (servicios.length === 0) {
      const vacio = document.createElement('p');
      vacio.style.cssText = 'text-align:center;color:#94a3b8;font-size:10px;font-weight:900;text-transform:uppercase;padding:20px;';
      vacio.textContent = 'Sin servicios para este periodo';
      contenedor.appendChild(vacio);
    } else {
      const tit = document.createElement('p');
      tit.style.cssText = 'font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 6px 0;';
      tit.textContent = 'Detalle — ' + servicios.length + ' servicio' + (servicios.length!==1?'s':'');
      contenedor.appendChild(tit);

      servicios.forEach(function(r) {
        const precio=parseFloat(r.precioTotal||0);
        const pa=parseFloat(r.pagoPeluquera||0);
        const a1=parseFloat(r.pagoAyudante1||0);
        const ax=parseFloat(r.pagoAyudanteExtra||0);
        const n=parseFloat(r.ingresoAvipet||0);
        const pagado=r.estatusPago==='pagado';
        const tieneA1=a1>0, tieneAx=ax>0;

        const modoLabel = r.modoPago==='bs'?'Bs':r.modoPago==='mixto'?'Mixto':r.modoPago==='cashea'?'Cashea':'USD';
        const peluBruto=(precio*0.40).toFixed(2);
        const avBruto=(precio*0.60).toFixed(2);

        const card = document.createElement('div');
        card.style.cssText = 'background:#f8fafc;border-radius:10px;padding:10px 12px;margin-bottom:6px;border-left:4px solid #7c3aed;';
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;">' +
            '<div>' +
              '<p style="font-size:11px;font-weight:900;color:#1e293b;margin:0;text-transform:uppercase;">'+(r.paciente||'---')+'</p>' +
              '<p style="font-size:9px;color:#64748b;margin:2px 0;">'+(r.duenio||'')+(r.duenio?' &middot; ':'')+''+(r.fechaSimple||'')+'</p>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<p style="font-size:13px;font-weight:900;color:#1e293b;margin:0;font-family:monospace;">$'+precio.toFixed(2)+(r.modoPago==='bs'||r.modoPago==='cashea'?' <span style="font-size:9px;color:#92400e;">(Bs)</span>':'')+'</p>' +
              '<p style="font-size:9px;font-weight:900;color:'+(pagado?'#16a34a':'#dc2626')+';margin:0;">'+(pagado?'PAGADO '+modoLabel:'PENDIENTE')+'</p>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:5px;font-size:9px;align-items:center;">' +
            '<span style="color:#7c3aed;font-weight:700;">Pelu: '+(tieneA1?'($'+peluBruto+' - $1) = ':'')+'$'+pa.toFixed(2)+'</span>' +
            (tieneA1?'<span style="color:#2563eb;font-weight:700;">Ayu1: $'+a1.toFixed(2)+'</span>':'') +
            (tieneAx?'<span style="color:#ea580c;font-weight:700;">Extra: $'+ax.toFixed(2)+'</span>':'') +
            '<span style="color:#16a34a;font-weight:900;">Avipet: '+(tieneA1?'($'+avBruto+' - $1) = ':'')+'$'+n.toFixed(2)+'</span>' +
            '<button onclick="window.editarRegistroPelu(\''+r.id+'\')" style="margin-left:auto;background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:3px 10px;font-size:8px;font-weight:900;cursor:pointer;text-transform:uppercase;">Editar</button>' +
          '</div>';
        contenedor.appendChild(card);
      });
    }

    listaDiv.appendChild(contenedor);
  } catch(e) {
    listaDiv.innerHTML = '<p style="color:#dc2626;font-weight:900;text-align:center;padding:16px;">Error: '+e.message+'</p>';
  }
};

// ─── COMPATIBILIDAD: cargarReporte sigue funcionando ─────
window.cargarReporte = async () => {
  if (!_tabFinanzas) { window.mostrarMenuFinanzas(); return; }
  if (_tabFinanzas === 'veterinaria') { window.mostrarDashboardVet(); return; }
  if (_tabFinanzas === 'peluqueria')  { window.mostrarDashboardPelu(); return; }
};

window.cambiarPeriodoFinanzas = function(p) {
  _periodoActual = p;
  window.cargarReporte();
};

window.volverMenuFinanzas = function() {
  _tabFinanzas = null;
  window.mostrarMenuFinanzas();
};

window.cambiarTabFinanzas = function(tab) {
  _tabFinanzas = tab;
  window.cargarReporte();
};

// ─── AJUSTAR PAGO DESDE FINANZAS ─────────────────────────
window.ajustarPagoPeluqueria = async () => {
  const resFecha = await Swal.fire({
    title: 'Ajustar Pago - Seleccionar Fecha',
    html: '<p class="text-[11px] text-slate-500 mb-3">Fecha de los servicios a ajustar:</p>' +
          '<input type="date" id="swal_fecha_ajuste" class="w-full border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:border-blue-500">',
    showCancelButton: true,
    confirmButtonText: 'Ver servicios',
    cancelButtonText: 'Cancelar',
    preConfirm: () => {
      const val = document.getElementById('swal_fecha_ajuste')?.value;
      if (!val) { Swal.showValidationMessage('Selecciona una fecha'); return false; }
      const parts = val.split('-');
      return parseInt(parts[2]) + '/' + parseInt(parts[1]) + '/' + parts[0];
    }
  });
  if (!resFecha.isConfirmed) return;
  const fechaSimple = resFecha.value;

  try {
    const snap = await getDocs(query(collection(db,"servicios_estetica"), where("fechaSimple","==",fechaSimple)));
    if (snap.empty) {
      Swal.fire({ icon:'info', title:'Sin registros', text:'No hay servicios para: '+fechaSimple, timer:2000, showConfirmButton:false });
      return;
    }
    const todos = [];
    const pendientes = [];
    snap.forEach(d => {
      const r = d.data();
      todos.push({ id:d.id, ...r });
      if ((r.estatusPago||'pendiente') !== 'pagado') pendientes.push({ id:d.id, ...r });
    });
    if (pendientes.length === 0) {
      Swal.fire({ icon:'info', title:'Todo pagado', text:'No hay pendientes para '+fechaSimple, timer:2000, showConfirmButton:false });
      return;
    }
    let htmlLista = '<p class="text-[10px] text-slate-500 mb-2">Marca los que SI fueron pagados:</p>';
    htmlLista += '<div class="max-h-60 overflow-y-auto border border-slate-200 rounded-xl p-2">';
    pendientes.forEach(r => {
      const precio = parseFloat(r.precioTotal||0).toFixed(2);
      htmlLista += '<label class="flex items-center gap-2 py-1.5 border-b border-slate-100 cursor-pointer">';
      htmlLista += '<input type="checkbox" class="chk-ajuste w-4 h-4 accent-blue-600" value="' + r.id + '">';
      htmlLista += '<span class="text-[10px] font-bold text-slate-700 flex-1">' + (r.paciente||'---') + ' &middot; ' + (r.duenio||'') + '</span>';
      htmlLista += '<span class="text-[10px] font-black">$' + precio + '</span>';
      htmlLista += '</label>';
    });
    htmlLista += '</div>';
    htmlLista += '<label class="flex items-center gap-2 mt-2 cursor-pointer">';
    htmlLista += '<input type="checkbox" id="chk_todos" onchange="document.querySelectorAll(\'.chk-ajuste\').forEach(function(c){c.checked=document.getElementById(\'chk_todos\').checked;})">';
    htmlLista += '<span class="text-[10px] font-bold text-slate-600">Seleccionar todos</span>';
    htmlLista += '</label>';

    const resServ = await Swal.fire({
      title: 'Ajustar - ' + fechaSimple,
      html: htmlLista,
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const sel = Array.from(document.querySelectorAll('.chk-ajuste:checked')).map(function(c){return c.value;});
        if (sel.length === 0) { Swal.showValidationMessage('Marca al menos uno'); return false; }
        return sel;
      }
    });
    if (!resServ.isConfirmed) return;
    const idsAjustar = resServ.value;

    let htmlModo = '<div class="flex flex-col gap-2 mt-2">';
    htmlModo += '<button type="button" onclick="window._modoAjuste=\'usd\';Swal.clickConfirm()" class="w-full py-3 rounded-xl border-2 border-blue-200 bg-blue-50 font-black text-sm text-blue-700 hover:bg-blue-600 hover:text-white">Dolares (USD)</button>';
    htmlModo += '<button type="button" onclick="window._modoAjuste=\'bs\';Swal.clickConfirm()" class="w-full py-3 rounded-xl border-2 border-amber-200 bg-amber-50 font-black text-sm text-amber-700 hover:bg-amber-500 hover:text-white">Bolivares (Bs)</button>';
    htmlModo += '<button type="button" onclick="window._modoAjuste=\'mixto\';Swal.clickConfirm()" class="w-full py-3 rounded-xl border-2 border-slate-200 bg-slate-50 font-black text-sm text-slate-600 hover:bg-slate-600 hover:text-white">Mixto</button>';
    htmlModo += '</div>';

    window._modoAjuste = null;
    await Swal.fire({
      title: 'Como pagaron?',
      html: htmlModo,
      showConfirmButton: false,
      showCancelButton: true,
      cancelButtonText: 'Cancelar'
    });

    const modo = window._modoAjuste;
    window._modoAjuste = null;
    if (!modo) return;

    let actualizados = 0;
    for (let i = 0; i < idsAjustar.length; i++) {
      const id = idsAjustar[i];
      const serv = pendientes.find(function(p){return p.id===id;});
      const monto = parseFloat(serv ? serv.precioTotal : 0);
      let montUSD = monto, montBS = 0;
      if (modo === 'bs')    { montUSD = 0; montBS = monto; }
      if (modo === 'mixto') { montUSD = monto/2; montBS = monto/2; }
      await updateDoc(doc(db,"servicios_estetica",id), {
        estatusPago: 'pagado',
        modoPago: modo,
        montoPagadoUSD: montUSD,
        montoPagadoBS: montBS,
        ajustadoManualmente: true,
        actualizadoEn: serverTimestamp()
      });
      actualizados++;
    }
    await Swal.fire({ icon:'success', title:actualizados + ' ajustado(s)', text:fechaSimple + ' - ' + modo.toUpperCase(), timer:2000, showConfirmButton:false });
    window.cargarReporte();
  } catch(e) { console.error(e); alert('Error: '+e.message); }
};

// ─── RESUMEN SEMANAL PELUQUERIA ───────────────────────────
window.editarRegistroPelu = async (idDoc) => {
  let r;
  try {
    const snap = await getDoc(doc(db, "servicios_estetica", idDoc));
    if (!snap.exists()) return alert("Registro no encontrado.");
    r = { id: snap.id, ...snap.data() };
  } catch(e) { return alert("Error cargando registro: " + e.message); }

  const precio = parseFloat(r.precioTotal||0);

  // Detectar modo actual
  const tieneAyu1  = parseFloat(r.pagoAyudante1||0) > 0;
  const tieneAyuEx = parseFloat(r.pagoAyudanteExtra||0) > 0;
  const tieneTrid  = r.tridente || false;
  let modoActual = 'solo_pelu';
  if (tieneTrid && tieneAyuEx && parseFloat(r.pagoPeluquera||0) > 0) modoActual = 'tridente';
  else if (tieneAyuEx && tieneAyu1 && parseFloat(r.pagoPeluquera||0) === 0) modoActual = 'extra_con_ayu1';
  else if (tieneAyuEx && parseFloat(r.pagoPeluquera||0) === 0) modoActual = 'extra_solo';
  else if (tieneAyu1) modoActual = 'pelu_ayu1';

  const modos = [
    { val:'solo_pelu',      label:'Solo Peluquera',                        desc:'−12% admin · Pelu 50% / Avipet 50%' },
    { val:'pelu_ayu1',      label:'Peluquera + Adriani',                   desc:'−12% admin · (Pelu+$2)/2 · Adriani $2 · (Avipet−$2)/2' },
    { val:'extra_solo',     label:'Daniel SOLO (sin Adriani)',              desc:'−12% admin · Daniel 50% / Avipet 50%' },
    { val:'extra_con_ayu1', label:'Daniel + Adriani',                      desc:'−12% admin · (Daniel+$2)/2 · Adriani $2 · (Avipet−$2)/2' },
    { val:'tridente',       label:'Tridente (Pelu + Daniel + Avipet)',      desc:'−12% admin · Pelu 1/3 · Daniel 1/3 · Avipet 1/3' },
  ];

  const opsModo = modos.map(m =>
    '<option value="'+m.val+'" '+(m.val===modoActual?'selected':'')+'>'+m.label+'</option>'
  ).join('');

  const opsPago = [
    '<option value="usd"    '+(r.modoPago==='usd'   ?'selected':'')+'>USD</option>',
    '<option value="bs"     '+(r.modoPago==='bs'    ?'selected':'')+'>Bolivares</option>',
    '<option value="mixto"  '+(r.modoPago==='mixto' ?'selected':'')+'>Mixto</option>',
    '<option value="cashea" '+((r.modoPago==='cashea'||r.formaPago==='cashea')?'selected':'')+'>🟣 Cashea</option>',
  ].join('');

  const { value: form } = await Swal.fire({
    title: 'Editar: ' + (r.paciente||'---'),
    width: 480,
    html:
      '<div style="text-align:left;display:flex;flex-direction:column;gap:10px;">' +

      '<div><label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;display:block;margin-bottom:3px;">Monto cobrado ($)</label>' +
      '<input id="ep_precio" type="number" step="0.50" min="0" value="'+precio.toFixed(2)+'" style="width:100%;border:2px solid #e2e8f0;border-radius:8px;padding:8px 12px;font-size:14px;font-weight:900;outline:none;box-sizing:border-box;"></div>' +

      '<div><label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;display:block;margin-bottom:3px;">Quien trabajo</label>' +
      '<select id="ep_modo" style="width:100%;border:2px solid #e2e8f0;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;outline:none;background:#fff;">' +
      opsModo + '</select>' +
      '<div id="ep_desc" style="font-size:9px;color:#94a3b8;margin-top:3px;"></div></div>' +

      '<div><label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;display:block;margin-bottom:3px;">Insumos adicionales ($)</label>' +
      '<input id="ep_insumos" type="number" step="0.50" min="0" value="'+(parseFloat(r.insumosAdicionales||0)).toFixed(2)+'" style="width:100%;border:2px solid #e2e8f0;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;outline:none;box-sizing:border-box;" placeholder="0.00"></div>' +

      '<div><label style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;display:block;margin-bottom:3px;">Modo de pago</label>' +
      '<select id="ep_pago" style="width:100%;border:2px solid #e2e8f0;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;outline:none;background:#fff;">' +
      opsPago + '</select></div>' +

      '</div>',
    showCancelButton: true,
    confirmButtonText: 'Guardar cambios',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#f59e0b',
    didOpen: function() {
      const modosDesc = { solo_pelu:'Pelu 40% / Avipet 60%', pelu_ayu1:'(Pelu 40%-$1) / Adriani $2 / (Avipet 60%-$1)', extra_solo:'Daniel 40% / Avipet 60% (sin Adriani)', extra_con_ayu1:'(Daniel 40%-$1) / Adriani $2 / (Avipet 60%-$1)', tridente:'33.33% Pelu / 33.33% Daniel / 33.33% Avipet' };
      const sel = document.getElementById('ep_modo');
      const desc = document.getElementById('ep_desc');
      if (sel && desc) {
        desc.textContent = modosDesc[sel.value] || '';
        sel.addEventListener('change', function() { desc.textContent = modosDesc[this.value] || ''; });
      }
    },
    preConfirm: function() {
      return {
        precioTotal:        parseFloat(document.getElementById('ep_precio')?.value)  || 0,
        modo:               document.getElementById('ep_modo')?.value   || 'solo_pelu',
        insumosAdicionales: parseFloat(document.getElementById('ep_insumos')?.value) || 0,
        modoPago:           document.getElementById('ep_pago')?.value   || 'bs',
      };
    }
  });

  if (!form) return;

  const p      = form.precioTotal;
  const insumos= form.insumosAdicionales;
  const base   = p - insumos;
  let pagoPeluquera=0, pagoAyudante1=0, pagoAyudanteExtra=0, ingresoAvipet=0, tridente=false;

  if (form.modo === 'tridente') {
    // Pelu + Extra + Avipet — 3 partes iguales
    const tercio      = parseFloat((base / 3).toFixed(2));
    pagoPeluquera     = tercio;
    pagoAyudanteExtra = tercio;
    ingresoAvipet     = parseFloat((base - tercio - tercio).toFixed(2));
    tridente          = true;
  } else if (form.modo === 'extra_solo') {
    // Daniel solo — sin Adriani
    pagoAyudanteExtra = parseFloat((base * 0.40).toFixed(2));
    ingresoAvipet     = parseFloat((base * 0.60).toFixed(2));
  } else if (form.modo === 'extra_con_ayu1') {
    // Daniel + Adriani — Daniel 40%-$1 / Adriani $2 ($1 de Daniel + $1 de Avipet) / Avipet 60%-$1
    pagoAyudanteExtra = parseFloat((base * 0.40 - 1).toFixed(2));
    pagoAyudante1     = 2;
    ingresoAvipet     = parseFloat((base * 0.60 - 1).toFixed(2));
  } else if (form.modo === 'pelu_ayu1') {
    // Peluquera + Ayudante Principal
    pagoPeluquera = parseFloat((base * 0.40 - 1).toFixed(2));
    pagoAyudante1 = 2;
    ingresoAvipet = parseFloat((base * 0.60 - 1).toFixed(2));
  } else {
    // Solo peluquera
    pagoPeluquera = parseFloat((base * 0.40).toFixed(2));
    ingresoAvipet = parseFloat((base * 0.60).toFixed(2));
  }

  try {
    // Recalcular montoPagadoUSD / montoPagadoBS / formaPago según modoPago elegido
    const _mp = form.modoPago;
    const _mpagoExtra = {};
    if (_mp === 'cashea') {
      _mpagoExtra.montoPagadoUSD = 0;
      _mpagoExtra.montoPagadoBS  = p;
      _mpagoExtra.formaPago      = 'cashea';
    } else if (_mp === 'bs') {
      _mpagoExtra.montoPagadoUSD = 0;
      _mpagoExtra.montoPagadoBS  = p;
      _mpagoExtra.formaPago      = 'bs';
    } else if (_mp === 'usd') {
      _mpagoExtra.montoPagadoUSD = p;
      _mpagoExtra.montoPagadoBS  = 0;
      _mpagoExtra.formaPago      = 'usd';
    }
    await updateDoc(doc(db, "servicios_estetica", idDoc), {
      precioTotal:        p,
      pagoPeluquera,
      pagoAyudante1,
      pagoAyudanteExtra,
      ingresoAvipet,
      insumosAdicionales: insumos,
      modoPago:           _mp,
      tridente,
      editadoEn:          serverTimestamp(),
      ..._mpagoExtra,
    });
    await Swal.fire({ icon:'success', title:'Registro actualizado', timer:1500, showConfirmButton:false });
    window.mostrarDashboardPelu();
  } catch(e) { alert("Error guardando: " + e.message); }
};

window.pagarRegistroPeluFinanzas = async (idDoc, paciente, precio) => {
  const { value: modoPago } = await Swal.fire({
    title: '💰 Registrar pago — ' + paciente,
    html:
      '<p style="font-size:11px;color:#64748b;margin-bottom:12px;">Monto: <b>$' + parseFloat(precio).toFixed(2) + '</b></p>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
        '<button type="button" onclick="document.getElementById(\'_mp\').value=\'usd\';Swal.clickConfirm()" style="padding:12px;border-radius:12px;border:2px solid #bbf7d0;background:#f0fdf4;font-weight:900;font-size:13px;color:#15803d;cursor:pointer;">💵 USD</button>' +
        '<button type="button" onclick="document.getElementById(\'_mp\').value=\'bs\';Swal.clickConfirm()" style="padding:12px;border-radius:12px;border:2px solid #fde68a;background:#fffbeb;font-weight:900;font-size:13px;color:#92400e;cursor:pointer;">🟡 Bolívares</button>' +
        '<button type="button" onclick="document.getElementById(\'_mp\').value=\'mixto\';Swal.clickConfirm()" style="padding:12px;border-radius:12px;border:2px solid #bfdbfe;background:#eff6ff;font-weight:900;font-size:13px;color:#1d4ed8;cursor:pointer;">🔀 Mixto</button>' +
        '<button type="button" onclick="document.getElementById(\'_mp\').value=\'cashea\';Swal.clickConfirm()" style="padding:12px;border-radius:12px;border:2px solid #e9d5ff;background:#faf5ff;font-weight:900;font-size:13px;color:#7c3aed;cursor:pointer;">🟣 Cashea</button>' +
        '<input type="hidden" id="_mp" value="">' +
      '</div>',
    showConfirmButton: false,
    showCancelButton: true,
    cancelButtonText: 'Cancelar',
    preConfirm: () => document.getElementById('_mp')?.value || null,
  });
  if (!modoPago) return;

  const p = parseFloat(precio);
  let montoPagadoUSD, montoPagadoBS;

  if (modoPago === 'mixto') {
    const { value: montosMixto } = await Swal.fire({
      title: '🔀 Pago Mixto',
      html:
        '<p style="font-size:11px;color:#64748b;margin-bottom:10px;">Total: <b>$' + p.toFixed(2) + '</b></p>' +
        '<label style="font-size:10px;font-weight:700;">💵 Monto en Dólares (USD)</label>' +
        '<input id="_swal_usd_fin" type="number" min="0" step="0.01" placeholder="0.00" class="swal2-input" style="margin:4px 0 10px 0;">' +
        '<label style="font-size:10px;font-weight:700;">🪙 Monto en Bolívares (equivalente en $)</label>' +
        '<input id="_swal_bs_fin" type="number" min="0" step="0.01" placeholder="0.00" class="swal2-input" style="margin:4px 0;">',
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0f766e',
      preConfirm: () => {
        const u = parseFloat(document.getElementById('_swal_usd_fin')?.value) || 0;
        const b = parseFloat(document.getElementById('_swal_bs_fin')?.value)  || 0;
        if (u <= 0 && b <= 0) { Swal.showValidationMessage('Ingresa al menos un monto.'); return false; }
        return { usd: u, bs: b };
      }
    });
    if (!montosMixto) return;
    montoPagadoUSD = montosMixto.usd;
    montoPagadoBS  = montosMixto.bs;
  } else if (modoPago === 'cashea') {
    montoPagadoUSD = 0;
    montoPagadoBS  = p;
  } else if (modoPago === 'bs') {
    montoPagadoUSD = 0;
    montoPagadoBS  = p;
  } else {
    // usd
    montoPagadoUSD = p;
    montoPagadoBS  = 0;
  }

  try {
    await updateDoc(doc(db, 'servicios_estetica', idDoc), {
      estatusPago:    'pagado',
      modoPago,
      formaPago:      modoPago === 'cashea' ? 'cashea' : (modoPago === 'bs' ? 'movil' : 'dolares'),
      montoPagadoUSD,
      montoPagadoBS,
      pagadoEn:       serverTimestamp(),
      mensajeEnviado: false,
    });
    await Swal.fire({ icon:'success', title:'✅ Pago registrado', text: paciente + ' — ' + modoPago.toUpperCase(), timer:1500, showConfirmButton:false });
    window.mostrarDashboardPelu();
  } catch(e) { alert('Error: ' + e.message); }
};

window.verResumenSemanalPelu = async () => {
  window.mostrarDashboardPelu && window.mostrarDashboardPelu();
};

window._verResumenSemanalPeluLegacy = async () => {
  try {
    const hoy = new Date();
    const fechas = [];
    const diaSemana = hoy.getDay();
    const diasDesdeElLunes = diaSemana === 0 ? 6 : diaSemana - 1;
    for (let i = diasDesdeElLunes; i >= 0; i--) {
      const d = new Date(hoy); d.setDate(hoy.getDate()-i);
      fechas.push(d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear());
    }

    // Consultar deudas pendientes del equipo
    const deudasEquipo = { peluquera:0, ayu1:0, ayuext:0 };
    const detDeudas = { peluquera:[], ayu1:[], ayuext:[] };
    try {
      const snapD = await getDocs(collection(db, "deudas"));
      snapD.forEach(function(d){
        const r = d.data();
        if (r.estado !== 'pagado' && deudasEquipo.hasOwnProperty(r.personaId)) {
          deudasEquipo[r.personaId] += parseFloat(r.monto||0);
          detDeudas[r.personaId].push({ desc: r.descripcion||'---', monto: parseFloat(r.monto||0) });
        }
      });
    } catch(e) { console.warn('[Finanzas] Error cargando deudas:', e.message); }

    const snap = await getDocs(collection(db,"servicios_estetica"));
    const servicios = [];
    snap.forEach(function(d) { const r=d.data(); if(fechas.includes(r.fechaSimple)) servicios.push({id:d.id,...r}); });

    if (servicios.length === 0) {
      Swal.fire({ icon:'info', title:'Sin servicios esta semana', timer:2000, showConfirmButton:false });
      return;
    }

    servicios.sort(function(a,b){return (a.fecha&&b.fecha)?(a.fecha.seconds||0)-(b.fecha.seconds||0):0;});

    let totalBruto=0, totalPelu=0, totalAyuExt=0, totalAvipet=0, pendiente=0, totalAdminMes=0;
    let perrosConAyu=0, perrosSinAyu=0;
    let totalPeluUSD=0, totalPeluBS=0, totalAvipetUSD=0, totalAvipetBS=0;
    let totalBrutoUSD=0, totalBrutoBS=0, totalBrutoCashea=0;
    let totalAyuExtUSD=0, totalAyuExtBS=0;
    // Netos reales (después de IVA y Cashea)
    let netoPeluReal=0, netoAvipetReal=0, netoAyuExtReal=0;
    // Totales de descuentos
    let totalIvaPelu=0, totalCasheaPelu=0;
    let totalIvaExt=0,  totalCasheaExt=0;
    let totalIvaAv=0,   totalCasheaAv=0;
    let rows = '';

    servicios.forEach(function(r) {
      const precio  = parseFloat(r.precioTotal||0);
      const pagPelu = parseFloat(r.pagoPeluquera||0);
      const pagA1   = parseFloat(r.pagoAyudante1||0);
      const pagAx   = parseFloat(r.pagoAyudanteExtra||0);
      const neto    = parseFloat(r.ingresoAvipet||0);
      const pagado  = r.estatusPago === 'pagado';
      const tieneA1 = pagA1 > 0;
      const modoPagoR = r.modoPago || 'usd';
      const esCashea = modoPagoR === 'cashea';

      // IVA, Cashea y Admin extraídos como fees incluidos en el precio (÷1.16, ÷1.10, ÷1.12)
      const ivaRec     = parseFloat((precio - precio / 1.16).toFixed(2));
      const casheaRec  = esCashea ? parseFloat((precio - precio / 1.10).toFixed(2)) : 0;
      const netoPostIC = parseFloat((precio - ivaRec - casheaRec).toFixed(2));
      const adminAmtMes= parseFloat((netoPostIC - netoPostIC / 1.12).toFixed(2));

      totalBruto    += precio;
      totalPelu     += pagPelu;
      totalAyuExt   += pagAx;
      totalAvipet   += neto;
      totalAdminMes += adminAmtMes;
      if (!pagado) pendiente += precio;
      if (tieneA1) perrosConAyu++; else perrosSinAyu++;

      // Distribuir IVA y Cashea proporcionalmente entre pelu/avipet/ayuExtra
      const ratio = precio > 0 ? 1 / precio : 0;
      const peluIVA    = parseFloat((ivaRec    * (pagPelu * ratio)).toFixed(2));
      const axIVA      = pagAx > 0 ? parseFloat((ivaRec    * (pagAx * ratio)).toFixed(2)) : 0;
      const avIVA      = parseFloat((ivaRec    - peluIVA - axIVA).toFixed(2));

      const peluCashea = esCashea ? parseFloat((casheaRec * (pagPelu * ratio)).toFixed(2)) : 0;
      const axCashea   = esCashea && pagAx > 0 ? parseFloat((casheaRec * (pagAx * ratio)).toFixed(2)) : 0;
      const avCashea   = esCashea ? parseFloat((casheaRec - peluCashea - axCashea).toFixed(2)) : 0;

      const peluNeto   = parseFloat((pagPelu - peluIVA - peluCashea).toFixed(2));
      const axNeto     = parseFloat((pagAx   - axIVA   - axCashea  ).toFixed(2));
      const avNeto     = parseFloat((neto    - avIVA   - avCashea  ).toFixed(2));

      netoPeluReal    += peluNeto;
      netoAyuExtReal  += axNeto;
      netoAvipetReal  += avNeto;
      totalIvaPelu    += peluIVA;   totalCasheaPelu += peluCashea;
      totalIvaExt     += axIVA;     totalCasheaExt  += axCashea;
      totalIvaAv      += avIVA;     totalCasheaAv   += avCashea;

      // Acumular por moneda
      if (modoPagoR === 'bs' || esCashea) {
        totalPeluBS   += peluNeto; totalAvipetBS += avNeto;
        totalBrutoBS  += precio;   totalAyuExtBS += axNeto;
        if (esCashea) totalBrutoCashea += precio;
      } else if (modoPagoR === 'mixto') {
        totalPeluUSD  += peluNeto/2; totalPeluBS   += peluNeto/2;
        totalAvipetUSD+= avNeto/2;   totalAvipetBS += avNeto/2;
        totalBrutoUSD += precio/2;   totalBrutoBS  += precio/2;
        totalAyuExtUSD+= axNeto/2;   totalAyuExtBS += axNeto/2;
      } else {
        totalPeluUSD  += peluNeto; totalAvipetUSD+= avNeto;
        totalBrutoUSD += precio;   totalAyuExtUSD+= axNeto;
      }

      const peluBruto   = pagPelu;
      const adminAmt    = parseFloat(r.cargoAdmin || 0) || parseFloat((precio*0.12).toFixed(2));
      const colorEst = pagado ? '#16a34a' : '#dc2626';

      // Celda Miguelina con descuentos visibles
      function _celdaPersona(bruto, resta1label, resta1, ivaAmt, casheaAmt, netoFinal, color) {
        let html = '$' + bruto.toFixed(2);
        if (resta1 > 0) html += ' −$' + resta1.toFixed(2) + ' ('+resta1label+')';
        html += '<br><span style="color:#92400e;font-size:7px;">−IVA $' + ivaAmt.toFixed(2) + '</span>';
        if (casheaAmt > 0) html += '<span style="color:#7c3aed;font-size:7px;"> −Cashea $' + casheaAmt.toFixed(2) + '</span>';
        html += '<br><b style="font-size:9px;color:'+color+';">= $' + netoFinal.toFixed(2) + '</b>';
        return '<td style="padding:4px 6px;text-align:center;color:'+color+';font-weight:700;font-size:8px;line-height:1.5;">' + html + '</td>';
      }

      rows += '<tr style="border-bottom:1px solid #f1f5f9;font-size:9px;">';
      rows += '<td style="padding:4px 6px;color:#64748b;">' + (r.fechaSimple||'---') + '</td>';
      rows += '<td style="padding:4px 6px;font-weight:700;text-transform:uppercase;">' + (r.paciente||'---') + '</td>';
      rows += '<td style="padding:4px 6px;text-align:center;font-weight:700;">$' + precio.toFixed(2) + '</td>';
      // Miguelina
      rows += _celdaPersona(peluBruto, tieneA1?'ayu':'', tieneA1?pagA1:0, peluIVA, peluCashea, peluNeto, '#7c3aed');
      // Ayu1 (exonerado — sin descuentos)
      rows += '<td style="padding:4px 6px;text-align:center;color:#2563eb;font-weight:700;">' + (tieneA1 ? '$'+pagA1.toFixed(2) : '&mdash;') + '</td>';
      // Extra
      if (pagAx > 0) {
        rows += _celdaPersona(pagAx, '', 0, axIVA, axCashea, axNeto, '#ea580c');
      } else {
        rows += '<td style="padding:4px 6px;text-align:center;color:#ea580c;font-weight:700;">&mdash;</td>';
      }
      // Avipet: muestra admin + split
      {
        let avHtml = '';
        if (adminAmt > 0) avHtml += '<span style="color:#92400e;font-size:7px;">Admin $'+adminAmt.toFixed(2)+'</span><br>';
        avHtml += '$'+neto.toFixed(2)+' (split)';
        avHtml += '<br><span style="color:#92400e;font-size:7px;">−IVA $'+avIVA.toFixed(2)+'</span>';
        if (avCashea > 0) avHtml += '<span style="color:#7c3aed;font-size:7px;"> −Cashea $'+avCashea.toFixed(2)+'</span>';
        const avTotal = adminAmt + avNeto;
        avHtml += '<br><b style="font-size:9px;color:#16a34a;">= $'+avTotal.toFixed(2)+'</b>';
        rows += '<td style="padding:4px 6px;text-align:center;color:#16a34a;font-weight:700;font-size:8px;line-height:1.5;">'+avHtml+'</td>';
      }
      // Pago
      var modoPago = r.modoPago || '';
      var labelPago = 'PEND';
      if (r.estatusPago === 'pagado') {
        if (modoPago === 'bs') labelPago = '$' + precio.toFixed(2) + ' Bs';
        else if (esCashea) { const fee10=precio*_getCasheaFee(); labelPago = '$'+precio.toFixed(2)+' Bs<br><span style="color:#0f766e;font-size:7px;">Cashea -'+(_getCasheaFee()*100).toFixed(1)+'% = -$'+fee10.toFixed(2)+'</span>'; }
        else if (modoPago === 'mixto') labelPago = '$'+(precio/2).toFixed(2)+' USD + $'+(precio/2).toFixed(2)+' Bs';
        else labelPago = '$' + precio.toFixed(2) + ' USD';
      }
      rows += '<td style="padding:4px 6px;text-align:center;color:' + colorEst + ';font-weight:900;font-size:8px;">' + labelPago + '</td>';
      rows += '<td style="padding:4px 6px;text-align:center;display:flex;gap:4px;align-items:center;">' +
        '<button onclick="window.editarRegistroPelu(\''+r.id+'\')" style="background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:8px;font-weight:900;cursor:pointer;white-space:nowrap;">Editar</button>' +
        (!pagado ? '<button onclick="window.pagarRegistroPeluFinanzas(\''+r.id+'\',\''+((r.paciente||'').replace(/'/g,''))+'\','+precio+')" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:8px;font-weight:900;cursor:pointer;white-space:nowrap;">💰 Pagar</button>' : '') +
        '</td>';
      rows += '</tr>';
    });

    // Pago real ayudante: $1 x perros x 2 (uno de pelu + uno de Avipet)
    const pagoAyu1Real = perrosConAyu * 2;

    // Helper deuda
    const _tasa = parseFloat(window.tasaDolarHoy) || 1;
    function _desglosDeuda(ganado_usd, ganado_bs, deuda, colorUSD, colorBS, personaId, netoUSDparaBS) {
      const inputId = 'descDeuda_' + personaId;
      const hayDeuda = deuda > 0;
      const neto_bs = Math.max(0, ganado_bs - deuda);
      const bsLabel = netoUSDparaBS > 0
        ? 'Bs ' + (netoUSDparaBS * _tasa).toFixed(2) + ' (tasa ' + _tasa.toFixed(2) + ')'
        : '$' + neto_bs.toFixed(2);
      return '<div style="border-top:1px solid #fca5a5;margin-top:6px;padding-top:6px;background:#fef2f2;border-radius:8px;padding:8px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
          '<p style="font-size:8px;color:#dc2626;font-weight:900;margin:0;">' + (hayDeuda ? '⚠️ Deuda: $'+deuda.toFixed(2) : '➖ Descuento en tiquera') + '</p>' +
          (hayDeuda && personaId ? '<button onclick="window._abonarDeuda(\''+personaId+'\',parseFloat(document.getElementById(\''+inputId+'\').value||0))" style="background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:2px 7px;font-size:8px;font-weight:900;cursor:pointer;">Abonar</button>' : '') +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;margin-bottom:' + (hayDeuda?'4':'0') + 'px;">' +
          '<p style="font-size:8px;color:#64748b;margin:0;white-space:nowrap;">Descontar ($):</p>' +
          '<input id="'+inputId+'" type="number" min="0" step="0.01" value="'+(hayDeuda?deuda.toFixed(2):'0')+'" style="flex:1;border:1.5px solid #fca5a5;border-radius:6px;padding:3px 6px;font-size:11px;font-weight:900;color:#dc2626;text-align:center;">' +
        '</div>' +
        (hayDeuda ?
          '<div style="background:#dc2626;border-radius:6px;padding:3px 6px;display:flex;justify-content:space-between;">' +
            '<p style="font-size:8px;font-weight:900;color:#fff;margin:0;">Cobra en Bs:</p>' +
            '<p style="font-size:11px;font-weight:900;color:#fff;margin:0;">'+bsLabel+'</p>' +
          '</div>'
        : '') +
      '</div>';
    }

    const totalIvaGlobalMes  = totalIvaPelu + totalIvaExt + totalIvaAv;
    const totalCasheaGlobalMes = totalCasheaPelu + totalCasheaExt + totalCasheaAv;
    const distribuibleMes = totalBruto - totalIvaGlobalMes - totalCasheaGlobalMes - totalAdminMes;
    const netoAvipetTotal = totalAdminMes + netoAvipetReal;

    let htmlModal = '';

    // ── Barra de tasa ────────────────────────────────────────────────────────
    const _tasaActual = parseFloat(window.tasaDolarHoy) || 1;
    htmlModal += '<div style="display:flex;align-items:center;justify-content:space-between;background:#f1f5f9;border-radius:8px;padding:5px 10px;margin-bottom:8px;">';
    htmlModal += '<span style="font-size:9px;color:#475569;">💱 Tasa del día: <b style="color:#0f172a;">'+_tasaActual.toFixed(2)+' Bs/$</b></span>';
    htmlModal += '<button onclick="window.ajustarTasaDolar&&window.ajustarTasaDolar().then(()=>setTimeout(()=>_llamarFuncion(\'verResumenSemanalPelu\'),300));" style="background:#2563eb;color:#fff;border:none;border-radius:6px;padding:3px 10px;font-size:8px;font-weight:900;cursor:pointer;">Actualizar tasa</button>';
    htmlModal += '</div>';


    // ── BLOQUE 1: Resumen global ─────────────────────────────────────────────
    htmlModal += '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;margin-bottom:8px;">';
    htmlModal += '<p style="font-size:8px;font-weight:900;color:#94a3b8;text-transform:uppercase;margin:0 0 8px 0;letter-spacing:.05em;">Resumen — '+servicios.length+' servicio'+(servicios.length!==1?'s':'')+' · Con ayu: '+perrosConAyu+' · Sin ayu: '+perrosSinAyu+'</p>';
    // Fila 1: Bruto | −IVA | −Cashea
    htmlModal += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:6px;">';
    htmlModal += '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0;">Bruto cobrado</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#1e293b;margin:2px 0;font-family:monospace;">$'+totalBruto.toFixed(2)+'</p>';
    htmlModal += '</div>';
    htmlModal += '<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#b45309;text-transform:uppercase;margin:0;">−IVA 16% extraído ÷1.16</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#b45309;margin:2px 0;font-family:monospace;">−$'+totalIvaGlobalMes.toFixed(2)+'</p>';
    htmlModal += '<p style="font-size:7px;color:#92400e;margin:0;">sobre bruto</p>';
    htmlModal += '</div>';
    htmlModal += '<div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0;">−Cashea 10% extraído ÷1.10</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#7c3aed;margin:2px 0;font-family:monospace;">−$'+totalCasheaGlobalMes.toFixed(2)+'</p>';
    htmlModal += '<p style="font-size:7px;color:#7c3aed;margin:0;">sobre bruto</p>';
    htmlModal += '</div></div>';
    // Fila 2: −12% Admin | Distribuible | Pendiente
    htmlModal += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">';
    htmlModal += '<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#ea580c;text-transform:uppercase;margin:0;">−12% Admin</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#ea580c;margin:2px 0;font-family:monospace;">−$'+totalAdminMes.toFixed(2)+'</p>';
    htmlModal += '<p style="font-size:7px;color:#fb923c;margin:0;">extraído ÷1.12</p>';
    htmlModal += '</div>';
    htmlModal += '<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#2563eb;text-transform:uppercase;margin:0;">Distribuible</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#2563eb;margin:2px 0;font-family:monospace;">$'+distribuibleMes.toFixed(2)+'</p>';
    htmlModal += '<p style="font-size:7px;color:#3b82f6;margin:0;">split 50/50</p>';
    htmlModal += '</div>';
    htmlModal += '<div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:8px;padding:8px;text-align:center;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0;">Pendiente</p>';
    htmlModal += '<p style="font-size:17px;font-weight:900;color:#dc2626;margin:2px 0;font-family:monospace;">$'+pendiente.toFixed(2)+'</p>';
    htmlModal += '<p style="font-size:7px;color:#ef4444;margin:0;">sin cobrar</p>';
    htmlModal += '</div></div></div>';

    // ── BLOQUE 2: Distribución por persona ──────────────────────────────────
    htmlModal += '<p style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0 0 6px 0;letter-spacing:.05em;">Distribución del equipo</p>';
    htmlModal += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">';

    // Miguelina — neto real = bruto − Adriani − IVA − Cashea
    const ayu1Total = perrosConAyu * 2;
    const totalNetoPeluModal = totalPelu - ayu1Total - totalIvaPelu - totalCasheaPelu;
    htmlModal += '<div style="background:#f5f3ff;border-radius:12px;padding:10px;">';
    htmlModal += '<p style="font-size:8px;font-weight:900;color:#7c3aed;text-transform:uppercase;margin:0 0 4px 0;">Miguelina</p>';
    if (totalPeluUSD > 0 && totalPeluBS > 0) {
      htmlModal += '<p style="font-size:18px;font-weight:900;color:#7c3aed;margin:2px 0;">$'+totalPeluUSD.toFixed(2)+' USD</p>';
      htmlModal += '<p style="font-size:15px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalPeluBS.toFixed(2)+' en Bs</p>';
    } else if (totalPeluBS > 0) {
      htmlModal += '<p style="font-size:18px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalNetoPeluModal.toFixed(2)+' en Bs</p>';
    } else {
      htmlModal += '<p style="font-size:18px;font-weight:900;color:#7c3aed;margin:2px 0;">$'+totalNetoPeluModal.toFixed(2)+' USD</p>';
    }
    htmlModal += '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #ddd6fe;">';
    htmlModal += '<p style="font-size:8px;color:#64748b;margin:1px 0;">Split bruto: <b>$'+totalPelu.toFixed(2)+'</b></p>';
    if (perrosConAyu>0) htmlModal += '<p style="font-size:8px;color:#92400e;margin:1px 0;">−Ayudante x'+perrosConAyu+': <b>−$'+ayu1Total.toFixed(2)+'</b></p>';
    if (totalIvaPelu>0) htmlModal += '<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA (prop. bruto): <b>−$'+totalIvaPelu.toFixed(2)+'</b></p>';
    if (totalCasheaPelu>0) htmlModal += '<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea 10%: <b>−$'+totalCasheaPelu.toFixed(2)+'</b></p>';
    htmlModal += '<p style="font-size:9px;font-weight:900;color:#7c3aed;margin:3px 0 0 0;">Neto: <b>$'+totalNetoPeluModal.toFixed(2)+'</b></p>';
    htmlModal += '</div>';
    htmlModal += _desglosDeuda(totalPeluUSD, totalPeluBS, deudasEquipo['peluquera']||0, '#7c3aed', '#92400e', 'peluquera', totalNetoPeluModal);
    htmlModal += '<button onclick="(function(){var d=window._peluPrintData.miguelina;var el=document.getElementById(\'descDeuda_peluquera\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Miguelina\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#7c3aed;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Miguelina</button>';
    htmlModal += '</div>';

    // Avipet
    htmlModal += '<div style="background:#f0fdf4;border-radius:12px;padding:10px;">';
    htmlModal += '<p style="font-size:8px;font-weight:900;color:#16a34a;text-transform:uppercase;margin:0 0 4px 0;">Avipet</p>';
    htmlModal += '<p style="font-size:18px;font-weight:900;color:#16a34a;margin:2px 0;">$'+netoAvipetTotal.toFixed(2)+' USD</p>';
    htmlModal += '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #bbf7d0;">';
    htmlModal += '<p style="font-size:8px;color:#15803d;margin:1px 0;">+12% Admin: <b>$'+totalAdminMes.toFixed(2)+'</b></p>';
    htmlModal += '<p style="font-size:8px;color:#64748b;margin:1px 0;">Split bruto: <b>$'+totalAvipet.toFixed(2)+'</b></p>';
    if (totalIvaAv>0) htmlModal += '<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA (prop. bruto): <b>−$'+totalIvaAv.toFixed(2)+'</b></p>';
    if (totalCasheaAv>0) htmlModal += '<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea 10%: <b>−$'+totalCasheaAv.toFixed(2)+'</b></p>';
    htmlModal += '</div></div></div>';

    // Adriani + Daniel
    var ayu1USD = 0, ayu1BS = 0;
    servicios.forEach(function(r2) {
      if (parseFloat(r2.pagoAyudante1||0) > 0) {
        var mp = r2.modoPago || 'usd';
        if (mp === 'bs' || mp === 'cashea') { ayu1BS += 2; }
        else if (mp === 'mixto') { ayu1USD += 1; ayu1BS += 1; }
        else { ayu1USD += 2; }
      }
    });
    var totalAyu1 = ayu1USD + ayu1BS;
    var hayExtra = totalAyuExtUSD+totalAyuExtBS > 0;
    htmlModal += '<div style="display:grid;grid-template-columns:'+(hayExtra?'1fr 1fr':'1fr')+';gap:6px;margin-bottom:6px;">';
    htmlModal += '<div style="background:#eff6ff;border-radius:10px;padding:8px;">';
    htmlModal += '<p style="font-size:8px;font-weight:900;color:#2563eb;text-transform:uppercase;margin:0;">Adriani (ayudante)</p>';
    htmlModal += '<p style="font-size:8px;color:#94a3b8;margin:2px 0 4px 0;">'+perrosConAyu+' mascota'+(perrosConAyu!==1?'s':'')+' × $2 · sin IVA</p>';
    if (ayu1USD>0&&ayu1BS>0){htmlModal+='<p style="font-size:16px;font-weight:900;color:#2563eb;margin:2px 0;">$'+ayu1USD.toFixed(2)+' USD</p><p style="font-size:14px;font-weight:900;color:#92400e;margin:2px 0;">$'+ayu1BS.toFixed(2)+' Bs</p>';}
    else if (ayu1BS>0){htmlModal+='<p style="font-size:16px;font-weight:900;color:#92400e;margin:2px 0;">$'+ayu1BS.toFixed(2)+' Bs</p>';}
    else{htmlModal+='<p style="font-size:16px;font-weight:900;color:#2563eb;margin:2px 0;">$'+ayu1USD.toFixed(2)+' USD</p>';}
    htmlModal += _desglosDeuda(ayu1USD, ayu1BS, deudasEquipo['ayu1']||0, '#2563eb', '#92400e', 'ayu1');
    htmlModal += '<button onclick="(function(){var d=window._peluPrintData.adriani;var el=document.getElementById(\'descDeuda_ayu1\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Adriani\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Adriani</button>';
    htmlModal += '</div>';
    if (hayExtra) {
      const totalNetoExtModal = totalAyuExt - totalIvaExt - totalCasheaExt;
      htmlModal += '<div style="background:#fff7ed;border-radius:10px;padding:8px;border:2px solid #fed7aa;">';
      htmlModal += '<p style="font-size:8px;font-weight:900;color:#ea580c;text-transform:uppercase;margin:0;">Daniel (extra)</p>';
      if (totalAyuExtUSD>0 && totalAyuExtBS>0) {
        htmlModal += '<p style="font-size:18px;font-weight:900;color:#ea580c;margin:2px 0;">$'+totalAyuExtUSD.toFixed(2)+' USD</p>';
        htmlModal += '<p style="font-size:15px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalAyuExtBS.toFixed(2)+' en Bs</p>';
      } else if (totalAyuExtBS>0) {
        htmlModal += '<p style="font-size:18px;font-weight:900;color:#92400e;margin:2px 0;">$'+totalAyuExtBS.toFixed(2)+' en Bs</p>';
      } else {
        htmlModal += '<p style="font-size:18px;font-weight:900;color:#ea580c;margin:2px 0;">$'+totalNetoExtModal.toFixed(2)+' USD</p>';
      }
      htmlModal += '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #fed7aa;">';
      htmlModal += '<p style="font-size:8px;color:#64748b;margin:1px 0;">Split bruto: <b>$'+totalAyuExt.toFixed(2)+'</b></p>';
      if (totalIvaExt>0) htmlModal += '<p style="font-size:8px;color:#92400e;margin:1px 0;">−IVA (÷1.16): <b>−$'+totalIvaExt.toFixed(2)+'</b></p>';
      if (totalCasheaExt>0) htmlModal += '<p style="font-size:8px;color:#7c3aed;margin:1px 0;">−Cashea 10%: <b>−$'+totalCasheaExt.toFixed(2)+'</b></p>';
      htmlModal += '</div>';
      htmlModal += _desglosDeuda(totalAyuExtUSD, totalAyuExtBS, deudasEquipo['ayuext']||0, '#ea580c', '#92400e', 'ayuext');
      htmlModal += '<button onclick="(function(){var d=window._peluPrintData.daniel;var el=document.getElementById(\'descDeuda_ayuext\');var desc=el?parseFloat(el.value||0):0;var desgl=[...d.desglose];if(desc>0)desgl.push({label:\'-Descuento\',val:\'-$\'+desc.toFixed(2)});window._imprimirReportePeluqueria(\'Daniel (Extra)\',d.neto-desc,desgl);})()" style="width:100%;margin-top:6px;background:#ea580c;color:#fff;border:none;border-radius:8px;padding:7px;font-size:9px;font-weight:900;cursor:pointer;">🖨️ Imprimir Daniel</button>';
      htmlModal += '</div>';
    }
    htmlModal += '</div>';

    // Cobros en monedas
    const totalBsBruto = totalBrutoBS - totalBrutoCashea;
    htmlModal += '<div style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:7px 10px;margin-bottom:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">';
    htmlModal += '<p style="font-size:7px;font-weight:900;color:#64748b;text-transform:uppercase;margin:0;flex:0 0 auto;">Cobros:</p>';
    if (totalBrutoUSD>0) htmlModal += '<p style="font-size:12px;font-weight:900;color:#16a34a;margin:0;">💵 $'+totalBrutoUSD.toFixed(2)+' USD</p>';
    if (totalBsBruto>0) htmlModal += '<p style="font-size:12px;font-weight:900;color:#b45309;margin:0;">🪙 $'+totalBsBruto.toFixed(2)+' Bs</p>';
    if (totalBrutoCashea>0){const fc=totalBrutoCashea*_getCasheaFee();htmlModal+='<p style="font-size:12px;font-weight:900;color:#0891b2;margin:0;">🟣 $'+totalBrutoCashea.toFixed(2)+' Cashea <span style="font-size:8px;color:#64748b;">(−'+(_getCasheaFee()*100).toFixed(1)+'% = −$'+fc.toFixed(2)+')</span></p>';}
    htmlModal += '</div>';

    // Tabla detallada
    htmlModal += '<div style="max-height:240px;overflow-y:auto;">';
    htmlModal += '<table style="width:100%;border-collapse:collapse;">';
    htmlModal += '<thead><tr style="background:#1e293b;color:#fff;font-size:8px;text-transform:uppercase;">';
    htmlModal += '<th style="padding:5px 6px;text-align:left;">Fecha</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:left;">Mascota</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;">Precio</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;">Miguelina</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;">Ayu1</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;color:#fed7aa;">Extra</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;">Avipet</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;">Pago</th>';
    htmlModal += '<th style="padding:5px 6px;text-align:center;"></th></tr></thead>';
    htmlModal += '<tbody>' + rows + '</tbody></table></div>';

    // Notas de deuda de empleados
    const hayDeudas = deudasEquipo.peluquera > 0 || deudasEquipo.ayu1 > 0 || deudasEquipo.ayuext > 0;
    if (hayDeudas) {
      htmlModal += '<div style="margin-top:10px;border-top:2px solid #fca5a5;padding-top:10px;">';
      htmlModal += '<p style="font-size:9px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0 0 6px 0;">Deudas pendientes del equipo</p>';

      var notasDeuda = [
        { pid:'peluquera', nombre:'Miguelina',           color:'#7c3aed', bg:'#faf5ff' },
        { pid:'ayu1',      nombre:'Ayudante Principal', color:'#2563eb', bg:'#eff6ff' },
        { pid:'ayuext',    nombre:'Ayudante Extra',     color:'#ea580c', bg:'#fff7ed' },
      ];

      notasDeuda.forEach(function(n) {
        if (deudasEquipo[n.pid] > 0) {
          htmlModal += '<div style="background:'+n.bg+';border:2px solid #fca5a5;border-radius:10px;padding:8px 12px;margin-bottom:6px;">';
          htmlModal += '<div style="display:flex;justify-content:space-between;align-items:center;">';
          htmlModal += '<p style="font-size:10px;font-weight:900;color:'+n.color+';margin:0;">'+n.nombre+'</p>';
          htmlModal += '<p style="font-size:14px;font-weight:900;color:#dc2626;margin:0;">Debe: $'+deudasEquipo[n.pid].toFixed(2)+'</p>';
          htmlModal += '</div>';
          if (detDeudas[n.pid].length > 0) {
            detDeudas[n.pid].forEach(function(d) {
              htmlModal += '<p style="font-size:9px;color:#64748b;margin:2px 0 0 0;">- '+d.desc+': $'+d.monto.toFixed(2)+'</p>';
            });
          }
          htmlModal += '</div>';
        }
      });
      htmlModal += '</div>';
    }

    // Datos para los botones de impresión (aquí ya están todas las variables)
    window._peluPrintData = {
      miguelina: { neto: totalNetoPeluModal, desglose: [
        {label:'Split bruto', val:'$'+totalPelu.toFixed(2)},
        ...(perrosConAyu>0?[{label:'-Ayudante x'+perrosConAyu, val:'-$'+(perrosConAyu*2).toFixed(2)}]:[]),
        ...(totalIvaPelu>0?[{label:'-IVA prop.', val:'-$'+totalIvaPelu.toFixed(2)}]:[]),
        ...(totalCasheaPelu>0?[{label:'-Cashea 10%', val:'-$'+totalCasheaPelu.toFixed(2)}]:[]),
      ]},
      adriani: perrosConAyu > 0 ? { neto: ayu1USD+ayu1BS, desglose: [
        {label:'Mascotas x $2', val:perrosConAyu+' × $2'},
      ]} : null,
      daniel: hayExtra ? { neto: totalAyuExt-totalIvaExt-totalCasheaExt, desglose: [
        {label:'Split bruto', val:'$'+totalAyuExt.toFixed(2)},
        ...(totalIvaExt>0?[{label:'-IVA prop.', val:'-$'+totalIvaExt.toFixed(2)}]:[]),
        ...(totalCasheaExt>0?[{label:'-Cashea 10%', val:'-$'+totalCasheaExt.toFixed(2)}]:[]),
      ]} : null,
    };

    Swal.fire({
      title: 'Resumen Semanal Peluqueria',
      width: 800,
      html: htmlModal,
      confirmButtonText: 'Cerrar',
      confirmButtonColor: '#1d4ed8'
    });

  } catch(e) { console.error(e); alert('Error: '+e.message); }
};

// ─── IMPRIMIR EN TIQUERA 58mm ────────────────────────────
function _imprimirTiquera(htmlBody) {
  const cfg = JSON.parse(localStorage.getItem('avipetConfigFiscal') || '{}');
  const razon = cfg.razonSocial || 'AVIPET';
  const dir   = cfg.direccionFiscal || '';
  const rif   = cfg.rifEmisor || '';
  const tasa  = parseFloat(window.tasaDolarHoy) || 1;
  const ahora = new Date();
  const fecha = ahora.toLocaleDateString('es-VE');
  const hora  = ahora.toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit'});
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    @page { margin:0; size:58mm auto; }
    body { font-family:'Courier New',monospace; font-size:13px; font-weight:900; width:52mm; color:#000; background:#fff; line-height:1.6; overflow-wrap:break-word; padding:2mm 3mm; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    * { font-weight:900 !important; color:#000 !important; }
    .c { text-align:center; }
    .r { text-align:right; }
    .hr { border-top:2px solid #000; margin:5px 0; }
    .row { display:flex; justify-content:space-between; font-size:13px; }
    .lbl { font-size:12px; }
    .val { }
  </style></head><body>
  <div class="c"><b>${razon}</b></div>
  ${rif ? `<div class="c" style="font-size:11px;font-weight:900;">RIF: ${rif}</div>` : ''}
  ${dir ? `<div class="c" style="font-size:11px;font-weight:900;">${dir}</div>` : ''}
  <div class="hr"></div>
  <div class="c" style="font-size:11px;font-weight:900;">${fecha} ${hora} · Tasa: ${tasa.toFixed(2)} Bs/$</div>
  <div class="hr"></div>
  ${htmlBody}
  <div class="hr"></div>
  <div class="c" style="font-size:9px;">— Reporte interno —</div>
  <br><br>
  </body></html>`;
  const win = window.open('','_blank','width=230,height=700');
  if (!win) { alert('Permite ventanas emergentes para imprimir.'); return; }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 400);
}

window._imprimirReporteDoctorSimple = function(nombre, g, deuda, deduccion) {
  const tasa      = parseFloat(window.tasaDolarHoy) || 1;
  const comision  = g.comision    || 0;
  const bruto     = g.bruto       || 0;
  const insumos   = g.insumos     || 0;
  const ivaDoc    = g.ivaDocTotal || 0;
  const casheaDoc = g.casheaFeeDoc|| 0;
  const neto      = Math.max(0, comision - ivaDoc - casheaDoc);
  const numAt     = (g.consultas||[]).length;
  const feePct    = (_getCasheaFee()*100).toFixed(1);
  const fp        = g.formasPago || {};

  // Desglose USD vs Bs
  const ventaUSD  = (fp.dolares||0) + (fp.mixtoUSD||0);
  const ventaBS   = (fp.movil||0) + (fp.mixtoBS||0) + (fp.cashea||0) + (fp.otro||0);
  const porcUSD   = bruto > 0 ? ventaUSD / bruto : 0;
  const porcBS    = bruto > 0 ? ventaBS  / bruto : 0;
  const netoUSD   = parseFloat((neto * porcUSD).toFixed(2));
  const netoBS    = parseFloat((neto * porcBS).toFixed(2));
  const hayMixto  = (fp.mixto||0) > 0;

  const netoDesglose = (ventaUSD > 0 || ventaBS > 0) ?
    `<div class="hr"></div>
    <div style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:3px 0;">Desglose cobro</div>
    ${ventaUSD>0?`<div class="row"><span class="lbl">💵 Cobrado USD</span><span style="color:#1d4ed8;font-weight:900;">$${ventaUSD.toFixed(2)}</span></div>`:''}
    ${ventaBS>0?`<div class="row"><span class="lbl">🪙 Cobrado Bs</span><span style="color:#92400e;font-weight:900;">$${ventaBS.toFixed(2)} (${(ventaBS*tasa).toFixed(0)} Bs)</span></div>`:''}
    ${hayMixto?`<div style="font-size:8px;color:#64748b;padding:1px 0;">  Mixto: $${(fp.mixtoUSD||0).toFixed(2)} USD + $${(fp.mixtoBS||0).toFixed(2)} Bs</div>`:''}
    <div class="hr"></div>
    <div style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:3px 0;">Neto doctor por moneda</div>
    ${netoUSD>0?`<div class="row"><span class="lbl">💵 Dr. en USD</span><span style="color:#1d4ed8;font-size:14px;font-weight:900;">$${netoUSD.toFixed(2)}</span></div>`:''}
    ${netoBS>0?`<div class="row"><span class="lbl">🪙 Dr. en Bs</span><span style="color:#92400e;font-size:14px;font-weight:900;">$${netoBS.toFixed(2)}<br><span style="font-size:9px;">${(netoBS*tasa).toFixed(0)} Bs</span></span></div>`:''}` : '';

  const servResumen = Object.values(g.servicios || {}).sort((a,b)=>b.count-a.count).map(s =>
    `<div class="row"><span class="lbl">${s.nombre}${s.cashea?' 🟣':''} x${s.count}</span><span>$${(s.netoDoc||0).toFixed(2)}</span></div>`
  ).join('');
  const fps = [
    { l:'Dolares', v: fp.dolares }, { l:'Pago Movil', v: fp.movil },
    { l:'Cashea', v: fp.cashea },
    fp.mixto > 0 ? { l:`Mixto  ($${(fp.mixtoUSD||0).toFixed(2)} USD + $${(fp.mixtoBS||0).toFixed(2)} Bs)`, v: fp.mixto } : null,
    { l:'Otro', v: fp.otro },
  ].filter(x=>x&&x.v>0).map(x=>`<div class="row"><span class="lbl">${x.l}</span><span>$${x.v.toFixed(2)}</span></div>`).join('');
  const body = `
  <div class="c"><b>REPORTE VETERINARIA</b></div>
  <div class="c" style="font-size:11px;font-weight:900;">${nombre}</div>
  <div class="c" style="font-size:10px;">${numAt} atención${numAt!==1?'es':''}</div>
  <div class="hr"></div>
  <div class="row"><span class="lbl">Bruto cobrado</span><span><b>$${bruto.toFixed(2)}</b></span></div>
  <div class="row"><span class="lbl">Insumos</span><span>−$${insumos.toFixed(2)}</span></div>
  <div class="row"><span class="lbl">Comisión bruta</span><span>$${comision.toFixed(2)}</span></div>
  ${ivaDoc>0?`<div class="row" style="color:#dc2626;"><span class="lbl">−IVA doctor</span><span>−$${ivaDoc.toFixed(2)}</span></div>`:''}
  ${casheaDoc>0?`<div class="row" style="color:#7c3aed;"><span class="lbl">−Fee Cashea ${feePct}%</span><span>−$${casheaDoc.toFixed(2)}</span></div>`:''}
  <div class="hr"></div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;">
    <span style="font-size:13px;font-weight:900;">NETO DOCTOR</span>
    <span style="font-size:16px;font-weight:900;">$${neto.toFixed(2)}</span>
  </div>
  ${netoDesglose}
  <div class="hr"></div>
  ${servResumen ? servResumen + '<div class="hr"></div>' : ''}
  ${fps}
  ${(deduccion>0||deuda>0)?`<div class="hr"></div>`:''}
  ${deduccion>0?`<div class="row" style="color:#dc2626;font-weight:900;"><span class="lbl">Descuento deuda</span><span>-$${deduccion.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;padding:4px 0;"><span style="font-size:13px;font-weight:900;">A COBRAR</span><span style="font-size:16px;font-weight:900;">$${Math.max(0,neto-deduccion).toFixed(2)}</span></div>`:''}
  ${deuda>0?`<div class="row" style="color:#dc2626;font-weight:700;"><span class="lbl">⚠️ Deuda pendiente</span><span>$${deuda.toFixed(2)}</span></div>`:''}`;
  _imprimirTiquera(body);
};

window._imprimirReporteDoctor = function(nombre, g, deuda, deduccion) {
  const tasa       = parseFloat(window.tasaDolarHoy) || 1;
  const comision   = g.comision   || 0;
  const bruto      = g.bruto      || 0;
  const insumos    = g.insumos    || 0;
  const ivaDoc     = g.ivaDocTotal|| 0;
  const casheaDoc  = g.casheaFeeDoc|| 0;
  const neto       = Math.max(0, comision - ivaDoc - casheaDoc);
  const numAt      = (g.consultas||[]).length;
  const feePct     = (_getCasheaFee()*100).toFixed(1);

  // ── Desglose por consulta ───────────────────────────────
  let rowsConsultas = '';
  (g.consultasDetalle || []).forEach(function(c, ci) {
    const fStr = c.fecha && c.fecha.seconds
      ? new Date(c.fecha.seconds*1000).toLocaleDateString('es-VE',{day:'2-digit',month:'2-digit'})
      : (c.fecha || '');
    const pac = c.paciente || '';
    rowsConsultas += `<div style="margin-top:5px;padding-top:4px;border-top:1px dashed #ccc;">`;
    rowsConsultas += `<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:10px;font-weight:900;">#${ci+1} ${fStr} ${pac}</span><span style="font-size:14px;font-weight:900;color:${c.esCashea?'#7c3aed':'#1d4ed8'};">${c.fp==='cashea'?'🟣':''}$${c.neto.toFixed(2)}</span></div>`;
    c.servicios.forEach(function(s) {
      rowsConsultas += `<div style="margin:1px 0 0 4px;font-size:9px;font-weight:700;">`;
      rowsConsultas += `<div style="display:flex;justify-content:space-between;"><span>${s.nombre}</span><span>Precio $${s.precio.toFixed(2)}</span></div>`;
      if (s.insumos > 0) rowsConsultas += `<div style="display:flex;justify-content:space-between;color:#92400e;"><span>  Insumos${c.hematologia?' (inc. Hematología $10)':''}</span><span>−$${s.insumos.toFixed(2)}</span></div>`;
      rowsConsultas += `<div style="display:flex;justify-content:space-between;"><span>  ${s.porcDoc.toFixed(0)}% doc → Bruto</span><span>$${s.bruto.toFixed(2)}</span></div>`;
      if (s.iva > 0) rowsConsultas += `<div style="display:flex;justify-content:space-between;color:#dc2626;"><span>  IVA ${s.aliq}% (base $${s.baseIva.toFixed(2)})</span><span>−$${s.iva.toFixed(2)}</span></div>`;
      if (s.cashea > 0) rowsConsultas += `<div style="display:flex;justify-content:space-between;color:#7c3aed;"><span>  Fee Cashea ${feePct}%</span><span>−$${s.cashea.toFixed(2)}</span></div>`;
      rowsConsultas += `<div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #e2e8f0;margin-top:2px;padding-top:1px;"><span style="font-size:10px;font-weight:900;">  Dr. Neto</span><span style="font-size:13px;font-weight:900;">$${s.neto.toFixed(2)}</span></div>`;
      rowsConsultas += `</div>`;
    });
    rowsConsultas += `</div>`;
  });

  // ── Resumen de servicios ────────────────────────────────
  const servResumen = Object.values(g.servicios || {}).sort((a,b)=>b.count-a.count).map(s =>
    `<div class="row"><span class="lbl">${s.nombre}${s.cashea?' 🟣':''} x${s.count}</span><span>$${(s.netoDoc||0).toFixed(2)}</span></div>`
  ).join('');

  // ── Formas de pago y desglose USD/Bs ───────────────────
  const fp = g.formasPago || {};
  const tasa2 = parseFloat(window.tasaDolarHoy) || 1;
  const fps = [
    { l:'Dolares', v: fp.dolares }, { l:'Pago Movil', v: fp.movil },
    { l:'Cashea', v: fp.cashea },
    fp.mixto > 0 ? { l:`Mixto  ($${(fp.mixtoUSD||0).toFixed(2)} USD + $${(fp.mixtoBS||0).toFixed(2)} Bs)`, v: fp.mixto } : null,
    { l:'Otro', v: fp.otro },
  ].filter(x=>x&&x.v>0).map(x=>`<div class="row"><span class="lbl">${x.l}</span><span>$${x.v.toFixed(2)}</span></div>`).join('');

  const ventaUSD2 = (fp.dolares||0) + (fp.mixtoUSD||0);
  const ventaBS2  = (fp.movil||0) + (fp.mixtoBS||0) + (fp.cashea||0) + (fp.otro||0);
  const porcUSD2  = bruto > 0 ? ventaUSD2 / bruto : 0;
  const porcBS2   = bruto > 0 ? ventaBS2  / bruto : 0;
  const netoUSD2  = parseFloat((neto * porcUSD2).toFixed(2));
  const netoBS2   = parseFloat((neto * porcBS2).toFixed(2));
  const hayMixto2 = (fp.mixto||0) > 0;

  const netoDesglose2 = (ventaUSD2 > 0 || ventaBS2 > 0) ?
    `<div class="hr"></div>
    <div style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:3px 0;">Desglose cobro</div>
    ${ventaUSD2>0?`<div class="row"><span class="lbl">💵 Cobrado USD</span><span style="color:#1d4ed8;font-weight:900;">$${ventaUSD2.toFixed(2)}</span></div>`:''}
    ${ventaBS2>0?`<div class="row"><span class="lbl">🪙 Cobrado Bs</span><span style="color:#92400e;font-weight:900;">$${ventaBS2.toFixed(2)} (${(ventaBS2*tasa2).toFixed(0)} Bs)</span></div>`:''}
    ${hayMixto2?`<div style="font-size:8px;color:#64748b;padding:1px 0;">  Mixto: $${(fp.mixtoUSD||0).toFixed(2)} USD + $${(fp.mixtoBS||0).toFixed(2)} Bs</div>`:''}
    <div class="hr"></div>
    <div style="font-size:8px;font-weight:900;color:#64748b;text-transform:uppercase;margin:3px 0;">Neto doctor por moneda</div>
    ${netoUSD2>0?`<div class="row"><span class="lbl">💵 Dr. en USD</span><span style="color:#1d4ed8;font-size:14px;font-weight:900;">$${netoUSD2.toFixed(2)}</span></div>`:''}
    ${netoBS2>0?`<div class="row"><span class="lbl">🪙 Dr. en Bs</span><span style="color:#92400e;font-size:14px;font-weight:900;">$${netoBS2.toFixed(2)}<br><span style="font-size:9px;">${(netoBS2*tasa2).toFixed(0)} Bs</span></span></div>`:''}` : '';

  const body = `
  <div class="c"><b>DESGLOSE DETALLADO</b></div>
  <div class="c" style="font-size:11px;font-weight:900;">${nombre}</div>
  <div class="c" style="font-size:10px;">${numAt} atención${numAt!==1?'es':''}</div>
  <div class="hr"></div>
  <div style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;margin:3px 0;">Desglose por consulta</div>
  ${rowsConsultas}
  ${netoDesglose2}
  ${(deduccion>0||deuda>0)?`<div class="hr"></div>`:''}
  ${deduccion>0?`<div class="row" style="color:#dc2626;font-weight:900;"><span class="lbl">Descuento deuda</span><span>-$${deduccion.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;padding:4px 0;"><span style="font-size:13px;font-weight:900;">A COBRAR</span><span style="font-size:16px;font-weight:900;">$${Math.max(0,neto-deduccion).toFixed(2)}</span></div>`:''}
  ${deuda>0?`<div class="row" style="color:#dc2626;font-weight:700;"><span class="lbl">⚠️ Deuda pendiente</span><span>$${deuda.toFixed(2)}</span></div>`:''}`;
  _imprimirTiquera(body);
};

// Tiqueta individual por doctor en cirugía de equipo
window._imprimirTiquetaCirugiaDoctor = function(nombreDoctor, parte, nombreCirugia, precioTotal, alicuotaIVA) {
  const tasa = parseFloat(window.tasaDolarHoy) || 1;
  const aliq = alicuotaIVA != null ? parseFloat(alicuotaIVA) : 16;
  const ivaDoc = parseFloat((parte - parte / (1 + aliq / 100)).toFixed(2));
  const neto = parseFloat((parte - ivaDoc).toFixed(2));
  const partes = precioTotal > 0 ? Math.round(precioTotal / parte) : '?';
  const body = `
  <div class="c"><b>CIRUGÍA — REPARTO</b></div>
  <div class="c" style="font-size:11px;font-weight:900;">${nombreDoctor}</div>
  <div class="hr"></div>
  <div class="row"><span class="lbl">${nombreCirugia}</span></div>
  <div class="row"><span class="lbl">Total paciente</span><span>$${precioTotal.toFixed(2)}</span></div>
  <div class="row"><span class="lbl">÷ ${partes} partes</span><span style="color:#64748b;font-size:8px;">(doctores + Avipet)</span></div>
  <div class="hr"></div>
  <div class="row"><span class="lbl">Bruto doctor</span><span><b>$${parte.toFixed(2)}</b></span></div>
  ${aliq>0?`<div class="row"><span class="lbl">-IVA ${aliq}%</span><span>-$${ivaDoc.toFixed(2)}</span></div>`:`<div class="row"><span class="lbl" style="color:#16a34a;">IVA exento</span><span style="color:#16a34a;">$0.00</span></div>`}
  <div class="hr"></div>
  <div class="row"><span><b>NETO</b></span><span><b>$${neto.toFixed(2)}</b></span></div>
  <div class="row"><span class="lbl">En Bs (${tasa.toFixed(2)})</span><span><b>${(neto*tasa).toFixed(2)}</b></span></div>`;
  _imprimirTiquera(body);
};

window._imprimirReportePeluqueria = function(persona, monto, desglose, tasa) {
  const t = parseFloat(tasa||window.tasaDolarHoy) || 1;
  const bs = (monto * t).toFixed(2);
  const desgloseHtml = desglose.map(d=>`<div class="row"><span class="lbl">${d.label}</span><span>${d.val}</span></div>`).join('');
  const body = `
  <div class="c"><b>REPORTE PELUQUERIA</b></div>
  <div class="c" style="font-size:11px;font-weight:900;">${persona}</div>
  <div class="hr"></div>
  ${desgloseHtml}
  <div class="hr"></div>
  <div class="row"><span><b>NETO</b></span><span class="val">$${monto.toFixed(2)}</span></div>
  <div class="row"><span class="lbl">≈ Bs</span><span>${bs}</span></div>`;
  _imprimirTiquera(body);
};

// ─── CONTADOR DE MAQUINAS ─────────────────────────────────
async function _renderizarContadorMaquinas(consultas, fechas) {
  const listaDiv = document.getElementById('listaReporte');
  const netoDiv  = document.getElementById('repNeto');
  if (!listaDiv) return;
  const conteo = {};
  Object.keys(SERVICIOS_MAQUINA).forEach(s => { conteo[s] = { count: 0, total: 0, maquina: SERVICIOS_MAQUINA[s] }; });
  consultas.forEach(r => {
    const tratamiento = (r.tratamiento || '').toUpperCase();
    Object.keys(SERVICIOS_MAQUINA).forEach(serv => {
      if (tratamiento.includes(serv.split(' ')[0])) {
        conteo[serv].count++;
        conteo[serv].total += parseFloat(r.montoVenta || 0);
      }
    });
  });
  listaDiv.innerHTML = '';
  let totalServicios = 0;
  Object.entries(conteo).forEach(([servicio, data]) => {
    totalServicios += data.count;
    const colorBg     = data.count > 0 ? '#eff6ff' : '#f8fafc';
    const colorBorder = data.count > 0 ? '#bfdbfe' : '#e2e8f0';
    const colorText   = data.count > 0 ? '#1d4ed8' : '#94a3b8';
    const div = document.createElement('div');
    div.style.cssText = 'background:'+colorBg+';border:2px solid '+colorBorder+';border-radius:14px;padding:14px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;';
    div.innerHTML =
      '<div>' +
        '<p style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;">' + data.maquina + '</p>' +
        '<p style="font-size:13px;font-weight:900;color:#1e293b;">' + servicio + '</p>' +
      '</div>' +
      '<div style="text-align:right;">' +
        '<p style="font-size:28px;font-weight:900;color:'+colorText+';line-height:1;">' + data.count + '</p>' +
        '<p style="font-size:9px;color:#94a3b8;">servicio' + (data.count !== 1 ? 's' : '') + '</p>' +
      '</div>';
    listaDiv.appendChild(div);
  });
  const resumen = document.createElement('div');
  resumen.style.cssText = 'background:#1e293b;border-radius:14px;padding:14px;margin-top:8px;display:flex;justify-content:space-between;align-items:center;';
  resumen.innerHTML =
    '<p style="font-size:12px;font-weight:900;color:#fff;text-transform:uppercase;">Total servicios con maquina</p>' +
    '<p style="font-size:28px;font-weight:900;color:#60a5fa;">' + totalServicios + '</p>';
  listaDiv.appendChild(resumen);
  if (netoDiv) netoDiv.innerHTML = '';
}

// ─── HELPER: aplicar abono en Firestore sin UI ───────────────
window._aplicarDeduccionDoc = async function(nombreDoc, totalDeuda, abono) {
  const personaId = nombreDoc.toLowerCase().replace(/\s+/g,'').replace('dr.','').replace('dra.','').trim();
  const snapD = await getDocs(collection(db, 'deudas'));
  const docsD = [];
  snapD.forEach(function(d) {
    const r = d.data();
    if (r.estado !== 'pagado' && (r.personaId||'').toLowerCase() === personaId) {
      docsD.push({ id: d.id, monto: parseFloat(r.monto||0), fecha: r.fecha?.seconds||0 });
    }
  });
  docsD.sort(function(a,b){ return a.fecha - b.fecha; });
  const batch = writeBatch(db);
  let restante = abono;
  for (const d2 of docsD) {
    if (restante <= 0) break;
    if (restante >= d2.monto) {
      batch.update(doc(db, 'deudas', d2.id), { estado:'pagado', montoPagado: d2.monto });
      restante -= d2.monto;
    } else {
      batch.update(doc(db, 'deudas', d2.id), { monto: parseFloat((d2.monto - restante).toFixed(2)) });
      restante = 0;
    }
  }
  await batch.commit();
};

// ─── DESCONTAR DEUDA DOCTOR VET + IMPRIMIR TICKET ───────────
window._descontarDeudaDoc = async function(personaId, nombreDoc, totalDeuda, inputId) {
  const inp = document.getElementById(inputId);
  const abono = parseFloat(inp?.value) || 0;
  if (abono <= 0) return Swal.fire({ icon:'warning', title:'Monto inválido', text:'Ingresa un monto mayor a $0' });
  if (abono > totalDeuda + 0.001) return Swal.fire({ icon:'warning', title:'Monto mayor a la deuda', text:'Máximo: $'+totalDeuda.toFixed(2) });

  const conf = await Swal.fire({
    icon: 'question',
    title: 'Descontar deuda',
    html: '<p>Se descontarán <b style="color:#dc2626;">$'+abono.toFixed(2)+'</b> de la deuda de <b>'+nombreDoc+'</b>.</p>' +
          '<p style="color:#64748b;font-size:12px;">Deuda restante: $'+(Math.max(0,totalDeuda-abono)).toFixed(2)+'</p>',
    showCancelButton: true,
    confirmButtonText: 'Confirmar y descontar',
    confirmButtonColor: '#dc2626',
    cancelButtonText: 'Cancelar'
  });
  if (!conf.isConfirmed) return;

  try {
    // Actualizar docs de deuda en Firestore (igual que _abonarDeuda)
    const snapD = await getDocs(collection(db, 'deudas'));
    const docsD = [];
    snapD.forEach(function(d) {
      const r = d.data();
      if (r.estado !== 'pagado' && (r.personaId||'').toLowerCase() === personaId) {
        docsD.push({ id: d.id, monto: parseFloat(r.monto||0), fecha: r.fecha?.seconds||0 });
      }
    });
    docsD.sort(function(a,b){ return a.fecha - b.fecha; });

    const batch = writeBatch(db);
    let restante = abono;
    for (const d2 of docsD) {
      if (restante <= 0) break;
      if (restante >= d2.monto) {
        batch.update(doc(db, 'deudas', d2.id), { estado:'pagado', montoPagado: d2.monto });
        restante -= d2.monto;
      } else {
        batch.update(doc(db, 'deudas', d2.id), { monto: parseFloat((d2.monto - restante).toFixed(2)) });
        restante = 0;
      }
    }
    await batch.commit();

    // Guardar deducción para que el ticket principal la muestre
    window._deduccionDoc = window._deduccionDoc || {};
    window._deduccionDoc[personaId] = (window._deduccionDoc[personaId] || 0) + abono;

    const deudaRestante = parseFloat((totalDeuda - abono).toFixed(2));
    // Imprimir ticket de descuento
    const fecha = new Date();
    const fechaStr = fecha.getDate()+'/'+(fecha.getMonth()+1)+'/'+fecha.getFullYear();
    const win = window.open('','_blank','width=400,height=500');
    if (win) {
      win.document.write(`<!doctype html><html><head><title>Descuento Deuda</title>
      <style>body{font-family:'Segoe UI',Arial,sans-serif;padding:24px;color:#1e293b;font-size:12px;}
      h2{font-size:15px;font-weight:900;text-transform:uppercase;margin:0 0 4px 0;color:#1d4ed8;}
      .row{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #e2e8f0;}
      .row.total{font-weight:900;font-size:14px;border-top:2px solid #1d4ed8;border-bottom:none;margin-top:4px;color:#1d4ed8;}
      .row.deuda{color:#dc2626;font-weight:700;}
      .row.restante{color:#f59e0b;font-weight:700;}
      .footer{margin-top:16px;font-size:9px;color:#94a3b8;text-align:center;border-top:1px dashed #e2e8f0;padding-top:8px;}
      </style></head><body>
      <h2>AVIPET — Descuento de Deuda</h2>
      <p style="font-size:9px;color:#64748b;margin:0 0 12px 0;">${fechaStr}</p>
      <div class="row"><span>Doctor</span><span style="font-weight:900;">${nombreDoc}</span></div>
      <div class="row deuda"><span>Deuda total</span><span>$${totalDeuda.toFixed(2)}</span></div>
      <div class="row" style="color:#dc2626;"><span>Monto descontado</span><span style="font-weight:900;">-$${abono.toFixed(2)}</span></div>
      <div class="row restante"><span>Deuda restante</span><span>$${deudaRestante.toFixed(2)}</span></div>
      <div class="footer">AVIPET · Centro Veterinario · Tienda Avícola Petare</div>
      </body></html>`);
      win.document.close();
      win.onload = function() { setTimeout(function(){ win.focus(); win.print(); }, 300); };
    }

    await Swal.fire({ icon:'success', title:'Descuento registrado', html:'<p>$'+abono.toFixed(2)+' descontados de la deuda de '+nombreDoc+'.</p>'+(deudaRestante>0?'<p style="color:#dc2626;">Deuda restante: $'+deudaRestante.toFixed(2)+'</p>':'<p style="color:#16a34a;font-weight:900;">¡Deuda saldada!</p>'), confirmButtonColor:'#16a34a' });
    window.mostrarDashboardVet && window.mostrarDashboardVet();
  } catch(e) {
    Swal.fire({ icon:'error', title:'Error', text: e.message });
  }
};

// ─── ABONAR DEUDA DESDE RESUMEN SEMANAL ──────────────────────
window._abonarDeuda = async function(personaId, totalDeuda) {
  const nombres = { peluquera:'Miguelina', ayu1:'Adriani', ayuext:'Daniel' };
  const nombre = nombres[personaId] || personaId;

  const { value: montoStr, isConfirmed } = await Swal.fire({
    title: 'Abonar deuda — ' + nombre,
    html: '<p style="color:#64748b;font-size:13px;margin-bottom:12px;">Deuda total: <b style="color:#dc2626;">$' + totalDeuda.toFixed(2) + '</b></p>' +
          '<input id="swal-abono" type="number" min="0.01" max="'+totalDeuda+'" step="0.01" placeholder="Monto a descontar ($)" ' +
          'style="width:100%;padding:10px;border:2px solid #e2e8f0;border-radius:8px;font-size:16px;font-weight:700;text-align:center;">',
    showCancelButton: true,
    confirmButtonText: 'Descontar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#16a34a',
    cancelButtonColor: '#6b7280',
    preConfirm: () => {
      const v = parseFloat(document.getElementById('swal-abono').value);
      if (!v || v <= 0) { Swal.showValidationMessage('Ingresa un monto mayor a $0'); return false; }
      if (v > totalDeuda) { Swal.showValidationMessage('No puede ser mayor a la deuda ($'+totalDeuda.toFixed(2)+')'); return false; }
      return v;
    }
  });

  if (!isConfirmed || !montoStr || isNaN(parseFloat(montoStr))) return;
  const abono = parseFloat(montoStr);

  try {
    // Cargar docs de deuda de esta persona, ordenados por fecha asc (pagar los más viejos primero)
    const snapD = await getDocs(collection(db, 'deudas'));
    const docs = [];
    snapD.forEach(d => {
      const r = d.data();
      if (r.estado !== 'pagado' && r.personaId === personaId) {
        docs.push({ id: d.id, monto: parseFloat(r.monto||0), fecha: r.fecha?.seconds||0 });
      }
    });
    docs.sort((a,b) => a.fecha - b.fecha);

    if (docs.length === 0) {
      return Swal.fire({ icon:'warning', title:'Sin deudas registradas', text:'No se encontraron deudas pendientes para '+nombre+' en el sistema.', confirmButtonColor:'#f59e0b' });
    }

    const batch = writeBatch(db);
    let restante = abono;
    for (const doc2 of docs) {
      if (restante <= 0) break;
      if (restante >= doc2.monto) {
        // Cubre esta deuda completa
        batch.update(doc(db, 'deudas', doc2.id), { estado: 'pagado', montoPagado: doc2.monto });
        restante -= doc2.monto;
      } else {
        // Abono parcial — reduce el monto
        batch.update(doc(db, 'deudas', doc2.id), { monto: parseFloat((doc2.monto - restante).toFixed(2)) });
        restante = 0;
      }
    }
    await batch.commit();

    const resto = parseFloat((totalDeuda - abono).toFixed(2));
    await Swal.fire({
      icon: 'success',
      title: 'Abono registrado',
      html: '<p>Se descontaron <b style="color:#16a34a;">$'+abono.toFixed(2)+'</b> de la deuda de '+nombre+'.</p>' +
            (resto > 0 ? '<p style="color:#dc2626;">Deuda restante: <b>$'+resto.toFixed(2)+'</b></p>' : '<p style="color:#16a34a;"><b>¡Deuda saldada!</b></p>'),
      confirmButtonColor: '#16a34a'
    });

    // Reabrir resumen semanal actualizado
    Swal.close();
    window.verResumenSemanalPelu && window.verResumenSemanalPelu();
  } catch(e) {
    Swal.fire({ icon:'error', title:'Error', text: e.message });
  }
};

console.log("finanzas.js v14 -- Abonar deuda desde resumen semanal");

// =========================================================
// ANÁLISIS DE RENTABILIDAD POR SERVICIO Y DOCTOR
// =========================================================
window.abrirAnalisisRentabilidad = async function() {
  const btn = document.getElementById('btnAnalisisRent');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Calculando...'; }
  try {
    const [snapCons, snapPelu, snapFact] = await Promise.all([
      getDocs(query(collection(db,'consultas'))),
      getDocs(query(collection(db,'servicios_estetica'))),
      getDocs(query(collection(db,'facturas')))
    ]);

    // Rentabilidad por servicio (veterinaria + peluquería)
    const porServicio = {};
    snapCons.forEach(d => {
      const c = d.data();
      const key = (c.servicio || 'Consulta General').toUpperCase();
      if (!porServicio[key]) porServicio[key] = { total: 0, count: 0, origen: '🏥' };
      const monto = parseFloat(c.montoVenta || 0);
      porServicio[key].total += monto;
      porServicio[key].count++;
    });
    snapPelu.forEach(d => {
      const c = d.data();
      const key = ('✂️ ' + (c.servicio || c.tipoServicio || 'Estética')).toUpperCase();
      if (!porServicio[key]) porServicio[key] = { total: 0, count: 0, origen: '✂️' };
      const monto = parseFloat(c.montoTotal || c.precio || 0);
      porServicio[key].total += monto;
      porServicio[key].count++;
    });

    // Rentabilidad por doctor/estilista
    const porDoctor = {};
    snapCons.forEach(d => {
      const c = d.data();
      const dr = ('🏥 ' + (c.doctor || 'Sin asignar')).toUpperCase();
      if (!porDoctor[dr]) porDoctor[dr] = { total: 0, count: 0 };
      porDoctor[dr].total += parseFloat(c.montoVenta || 0);
      porDoctor[dr].count++;
    });
    snapPelu.forEach(d => {
      const c = d.data();
      const dr = ('✂️ ' + (c.peluquera || c.estilista || 'Estética')).toUpperCase();
      if (!porDoctor[dr]) porDoctor[dr] = { total: 0, count: 0 };
      porDoctor[dr].total += parseFloat(c.montoTotal || c.precio || 0);
      porDoctor[dr].count++;
    });

    const sortedSvc = Object.entries(porServicio).sort(([,a],[,b]) => b.total - a.total).slice(0,15);
    const sortedDoc = Object.entries(porDoctor).sort(([,a],[,b]) => b.total - a.total);

    // Total facturado
    let totalFacturado = 0;
    snapFact.forEach(d => { totalFacturado += parseFloat(d.data().totalMoneda||0); });

    const filasServ = sortedSvc.map(([nombre, s]) =>
      `<tr style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:4px 8px;font-size:10px;font-weight:bold;">${nombre}</td>
        <td style="padding:4px 8px;text-align:center;font-size:10px;">${s.count}</td>
        <td style="padding:4px 8px;text-align:right;font-size:10px;font-weight:bold;color:#1d4ed8;">$${s.total.toFixed(2)}</td>
        <td style="padding:4px 8px;text-align:right;font-size:10px;color:#16a34a;">$${s.count ? (s.total/s.count).toFixed(2) : '0.00'}</td>
      </tr>`).join('');

    const filasDoc = sortedDoc.map(([nombre, d]) =>
      `<tr style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:4px 8px;font-size:10px;font-weight:bold;">👨‍⚕️ ${nombre}</td>
        <td style="padding:4px 8px;text-align:center;font-size:10px;">${d.count}</td>
        <td style="padding:4px 8px;text-align:right;font-size:10px;font-weight:bold;color:#1d4ed8;">$${d.total.toFixed(2)}</td>
        <td style="padding:4px 8px;text-align:right;font-size:10px;color:#16a34a;">$${d.count ? (d.total/d.count).toFixed(2) : '0.00'}</td>
      </tr>`).join('');

    Swal.fire({
      title: '📊 Análisis de Rentabilidad',
      html: `<div style="text-align:left;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
          <div style="background:#eff6ff;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:8px;color:#64748b;font-weight:bold;">TOTAL FACTURADO</div>
            <div style="font-size:16px;font-weight:900;color:#1d4ed8;">$${totalFacturado.toFixed(2)}</div>
          </div>
          <div style="background:#f0fdf4;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:8px;color:#64748b;font-weight:bold;">CONSULTAS TOTALES</div>
            <div style="font-size:16px;font-weight:900;color:#16a34a;">${snapCons.size}</div>
          </div>
        </div>
        <p style="font-size:10px;font-weight:900;color:#334155;margin-bottom:6px;text-transform:uppercase;">🏆 Top Servicios</p>
        <div style="max-height:200px;overflow-y:auto;margin-bottom:12px;">
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="background:#1e293b;color:#fff;position:sticky;top:0;">
              <th style="padding:4px 8px;font-size:9px;text-align:left;">Servicio</th>
              <th style="padding:4px 8px;font-size:9px;">Casos</th>
              <th style="padding:4px 8px;font-size:9px;">Total $</th>
              <th style="padding:4px 8px;font-size:9px;">Prom. $</th>
            </tr></thead>
            <tbody>${filasServ}</tbody>
          </table>
        </div>
        <p style="font-size:10px;font-weight:900;color:#334155;margin-bottom:6px;text-transform:uppercase;">👨‍⚕️ Por Doctor</p>
        <div style="max-height:160px;overflow-y:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="background:#1e293b;color:#fff;position:sticky;top:0;">
              <th style="padding:4px 8px;font-size:9px;text-align:left;">Doctor</th>
              <th style="padding:4px 8px;font-size:9px;">Casos</th>
              <th style="padding:4px 8px;font-size:9px;">Total $</th>
              <th style="padding:4px 8px;font-size:9px;">Prom. $</th>
            </tr></thead>
            <tbody>${filasDoc}</tbody>
          </table>
        </div>
      </div>`,
      width: 560,
      confirmButtonText: 'Cerrar', confirmButtonColor: '#1d4ed8'
    });
  } catch(e) {
    Swal.fire({ icon:'error', title:'Error', text: e.message });
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '📊 Rentabilidad'; }
  }
};

// =========================================================
// DIRECTORIO DE CLIENTES CON ESTADÍSTICAS
// =========================================================
window.abrirDirectorioClientes = async function() {
  const btn = document.getElementById('btnDirectorioClientes');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Cargando...'; }
  try {
    const [snapCons, snapPelu] = await Promise.all([
      getDocs(query(collection(db,'consultas'))),
      getDocs(query(collection(db,'servicios_estetica')))
    ]);
    const clientes = {};
    const _merge = (ci, nombre, telefono, monto, mascota, fecha) => {
      if (!ci) return;
      if (!clientes[ci]) clientes[ci] = { ci, nombre:'', telefono:'', mascotas: new Set(), visitas:0, totalGastado:0, ultimaVisita:'' };
      if (nombre && !clientes[ci].nombre) clientes[ci].nombre = nombre;
      if (telefono && !clientes[ci].telefono) clientes[ci].telefono = telefono;
      clientes[ci].visitas++;
      clientes[ci].totalGastado += monto;
      if (mascota) clientes[ci].mascotas.add(mascota);
      if (fecha && fecha > clientes[ci].ultimaVisita) clientes[ci].ultimaVisita = fecha;
    };
    snapCons.forEach(d => {
      const c = d.data();
      _merge((c.cedula||'').trim(), c.propietario||'', c.telefono||'', parseFloat(c.montoVenta||0), c.paciente, c.fechaSimple);
    });
    snapPelu.forEach(d => {
      const c = d.data();
      _merge((c.cedulaCliente||'').trim(), c.duenio||'', c.telefono||'', parseFloat(c.montoTotal||c.precio||0), c.mascota||c.nombreMascota, c.fechaSimple);
    });

    const lista = Object.values(clientes).sort((a,b) => b.totalGastado - a.totalGastado);

    const filas = lista.map(cl =>
      `<tr style="border-bottom:1px solid #f1f5f9;cursor:pointer;" class="hover:bg-slate-50">
        <td style="padding:4px 8px;font-size:10px;font-weight:bold;" data-nom></td>
        <td style="padding:4px 8px;font-size:10px;color:#64748b;">${cl.ci}</td>
        <td style="padding:4px 8px;font-size:10px;">${cl.visitas}</td>
        <td style="padding:4px 8px;font-size:10px;text-align:right;font-weight:bold;color:#1d4ed8;">$${cl.totalGastado.toFixed(2)}</td>
        <td style="padding:4px 8px;font-size:10px;color:#64748b;" data-mas></td>
        <td style="padding:4px 8px;font-size:10px;color:#64748b;">${cl.ultimaVisita||'—'}</td>
      </tr>`).join('');

    await Swal.fire({
      title: `👥 Directorio de Clientes (${lista.length})`,
      html: `<div style="text-align:left;">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
          <div style="background:#eff6ff;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:8px;color:#64748b;font-weight:bold;">CLIENTES</div>
            <div style="font-size:16px;font-weight:900;color:#1d4ed8;">${lista.length}</div>
          </div>
          <div style="background:#f0fdf4;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:8px;color:#64748b;font-weight:bold;">TOTAL GENERADO</div>
            <div style="font-size:14px;font-weight:900;color:#16a34a;">$${lista.reduce((s,c)=>s+c.totalGastado,0).toFixed(2)}</div>
          </div>
          <div style="background:#fef3c7;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:8px;color:#64748b;font-weight:bold;">PROM. POR CLIENTE</div>
            <div style="font-size:14px;font-weight:900;color:#d97706;">$${lista.length ? (lista.reduce((s,c)=>s+c.totalGastado,0)/lista.length).toFixed(2) : '0.00'}</div>
          </div>
        </div>
        <div style="max-height:350px;overflow-y:auto;" id="dirClientesTabla">
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="background:#1e293b;color:#fff;position:sticky;top:0;">
              <th style="padding:4px 8px;font-size:9px;text-align:left;">Nombre</th>
              <th style="padding:4px 8px;font-size:9px;">CI</th>
              <th style="padding:4px 8px;font-size:9px;">Visitas</th>
              <th style="padding:4px 8px;font-size:9px;">Total $</th>
              <th style="padding:4px 8px;font-size:9px;">Mascotas</th>
              <th style="padding:4px 8px;font-size:9px;">Última visita</th>
            </tr></thead>
            <tbody>${filas}</tbody>
          </table>
        </div>
      </div>`,
      width: 700,
      confirmButtonText: 'Cerrar', confirmButtonColor: '#1d4ed8',
      didOpen: () => {
        // Rellenar datos de usuario via textContent (anti-XSS)
        const rows = document.querySelectorAll('#dirClientesTabla tbody tr');
        rows.forEach((tr, idx) => {
          const cl = lista[idx];
          if (!cl) return;
          const nomEl = tr.querySelector('[data-nom]');
          const masEl = tr.querySelector('[data-mas]');
          if (nomEl) nomEl.textContent = cl.nombre || '—';
          if (masEl) masEl.textContent = [...cl.mascotas].join(', ') || '—';
        });
      }
    });
  } catch(e) {
    Swal.fire({ icon:'error', title:'Error', text: e.message });
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '👥 Directorio'; }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// MODULO DEUDAS / PRESTAMOS
// Coleccion Firebase: "deudas"
// Campos: persona, categoria, monto, descripcion, fecha, fechaSimple, estado
// ─────────────────────────────────────────────────────────────────────────────

// Personas predefinidas (quick-select)
const _PERSONAS_DEUDA = [
  { id:'darwin',   label:'Dr. Darwin',       color:'#2563eb', bg:'#eff6ff' },
  { id:'joan',     label:'Dr. Joan',          color:'#059669', bg:'#f0fdf4' },
  { id:'peluquera',label:'Miguelina',          color:'#7c3aed', bg:'#faf5ff' },
  { id:'ayu1',     label:'Ayudante Principal',color:'#0891b2', bg:'#ecfeff' },
  { id:'ayuext',   label:'Ayudante Extra',    color:'#ea580c', bg:'#fff7ed' },
  { id:'otro',     label:'Otra persona',      color:'#64748b', bg:'#f8fafc' },
];

window.abrirModuloDeudas = async () => {
  try {
    const snap = await getDocs(collection(db, "deudas"));
    const todas = [];
    snap.forEach(function(d){ todas.push({ id: d.id, ...d.data() }); });
    todas.sort(function(a,b){ return (b.fecha && a.fecha) ? (b.fecha.seconds||0)-(a.fecha.seconds||0) : 0; });

    // Calcular totales por estado
    let totalPendiente = 0, totalPagado = 0;
    todas.forEach(function(d){
      if (d.estado === 'pagado') totalPagado += parseFloat(d.monto||0);
      else totalPendiente += parseFloat(d.monto||0);
    });

    // Construir HTML de la lista
    let rowsHtml = '';
    if (todas.length === 0) {
      rowsHtml = '<p style="text-align:center;color:#94a3b8;font-size:11px;padding:20px;font-weight:700;">Sin deudas registradas</p>';
    } else {
      todas.forEach(function(d) {
        const monto = parseFloat(d.monto||0);
        const pagado = d.estado === 'pagado';
        const colorBg = pagado ? '#f0fdf4' : '#fef2f2';
        const colorBorder = pagado ? '#86efac' : '#fca5a5';
        const colorMonto = pagado ? '#16a34a' : '#dc2626';
        rowsHtml +=
          '<div style="background:' + colorBg + ';border:1px solid ' + colorBorder + ';border-radius:12px;padding:10px 12px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">' +
            '<div>' +
              '<p style="font-size:11px;font-weight:900;color:#1e293b;margin:0;">' + (d.persona||'---') + '</p>' +
              '<p style="font-size:9px;color:#64748b;margin:2px 0;">' + (d.descripcion||'---') + '</p>' +
              '<p style="font-size:8px;color:#94a3b8;margin:0;">' + (d.fechaSimple||'') + '</p>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<p style="font-size:14px;font-weight:900;color:' + colorMonto + ';margin:0;">$' + monto.toFixed(2) + '</p>' +
              '<p style="font-size:8px;font-weight:900;color:' + colorMonto + ';margin:0;">' + (pagado ? 'PAGADA' : 'PENDIENTE') + '</p>' +
              (!pagado ?
                '<div style="display:flex;gap:4px;margin-top:4px;">' +
                '<button onclick="window._abonarDeudaParcial(\'' + d.id + '\',' + monto + ',\'' + (d.persona||'') + '\')" ' +
                  'style="background:#f59e0b;color:#fff;border:none;border-radius:6px;padding:2px 8px;font-size:8px;font-weight:900;cursor:pointer;text-transform:uppercase;">' +
                  'Abonar</button>' +
                '<button onclick="window._marcarDeudaPagada(\'' + d.id + '\')" ' +
                  'style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:2px 8px;font-size:8px;font-weight:900;cursor:pointer;text-transform:uppercase;">' +
                  'Pagada ✓</button>' +
                '</div>' : '') +
            '</div>' +
          '</div>';
      });
    }

    const htmlModal =
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">' +
        '<div style="background:#fef2f2;border-radius:10px;padding:10px;text-align:center;">' +
          '<p style="font-size:8px;font-weight:900;color:#dc2626;text-transform:uppercase;margin:0;">Deuda pendiente</p>' +
          '<p style="font-size:20px;font-weight:900;color:#dc2626;margin:4px 0;">$' + totalPendiente.toFixed(2) + '</p>' +
        '</div>' +
        '<div style="background:#f0fdf4;border-radius:10px;padding:10px;text-align:center;">' +
          '<p style="font-size:8px;font-weight:900;color:#16a34a;text-transform:uppercase;margin:0;">Ya pagado</p>' +
          '<p style="font-size:20px;font-weight:900;color:#16a34a;margin:4px 0;">$' + totalPagado.toFixed(2) + '</p>' +
        '</div>' +
      '</div>' +
      '<div style="max-height:320px;overflow-y:auto;">' + rowsHtml + '</div>';

    Swal.fire({
      title: 'Deudas y Prestamos',
      width: 600,
      html: htmlModal,
      showCancelButton: true,
      confirmButtonText: '+ Nueva Deuda',
      cancelButtonText: 'Cerrar',
      confirmButtonColor: '#1d4ed8'
    }).then(function(res) {
      if (res.isConfirmed) window.registrarNuevaDeuda();
    });

  } catch(e) { console.error(e); alert('Error: ' + e.message); }
};

window._abonarDeudaParcial = async (idDeuda, montoTotal, nombrePersona) => {
  const { value: abono, isConfirmed } = await Swal.fire({
    title: 'Abonar deuda — ' + nombrePersona,
    html: '<p style="color:#64748b;font-size:13px;margin-bottom:10px;">Deuda: <b style="color:#dc2626;">$' + montoTotal.toFixed(2) + '</b></p>' +
          '<input id="swal_abono_p" type="number" min="0.01" max="' + montoTotal + '" step="0.01" placeholder="Monto a abonar ($)" ' +
          'style="width:100%;padding:10px;border:2px solid #e2e8f0;border-radius:8px;font-size:16px;font-weight:700;text-align:center;">',
    showCancelButton: true,
    confirmButtonText: '✅ Descontar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#16a34a',
    preConfirm: () => {
      const v = parseFloat(document.getElementById('swal_abono_p').value);
      if (!v || v <= 0) { Swal.showValidationMessage('Ingresa un monto mayor a $0'); return false; }
      if (v > montoTotal + 0.001) { Swal.showValidationMessage('Máximo: $' + montoTotal.toFixed(2)); return false; }
      return v;
    }
  });
  if (!isConfirmed || !abono) return;
  try {
    if (abono >= montoTotal - 0.001) {
      await updateDoc(doc(db, 'deudas', idDeuda), { estado: 'pagado', montoPagado: montoTotal, fechaPago: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'deudas', idDeuda), { monto: parseFloat((montoTotal - abono).toFixed(2)) });
    }
    const resto = Math.max(0, montoTotal - abono);
    await Swal.fire({ icon:'success', title:'Abono registrado',
      html: '<p><b>$' + abono.toFixed(2) + '</b> descontados.</p>' +
            (resto > 0 ? '<p style="color:#dc2626;">Restante: <b>$' + resto.toFixed(2) + '</b></p>' : '<p style="color:#16a34a;font-weight:900;">¡Deuda saldada!</p>'),
      timer: 2000, showConfirmButton: false });
    window.abrirModuloDeudas();
  } catch(e) { Swal.fire({ icon:'error', title:'Error', text: e.message }); }
};

window._marcarDeudaPagada = async (idDeuda) => {
  try {
    await updateDoc(doc(db, "deudas", idDeuda), {
      estado: 'pagado',
      fechaPago: serverTimestamp()
    });
    Swal.fire({ icon:'success', title:'Marcada como pagada', timer:1500, showConfirmButton:false });
    setTimeout(function(){ window.abrirModuloDeudas(); }, 1600);
  } catch(e) { alert('Error: ' + e.message); }
};

window.registrarNuevaDeuda = async () => {
  // Paso 1: elegir persona
  let htmlPersonas = '<p style="font-size:11px;color:#64748b;margin-bottom:10px;">Quien debe?</p>';
  htmlPersonas += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">';
  _PERSONAS_DEUDA.forEach(function(p) {
    htmlPersonas +=
      '<button type="button" ' +
        'onclick="window._personaDeudaSeleccionada=\'' + p.id + '\';\'' + p.label + '\';window._personaDeudaLabel=\'' + p.label + '\';document.querySelectorAll(\'.btn-pers-deuda\').forEach(function(b){b.style.opacity=\'0.4\';});this.style.opacity=\'1\';this.style.fontWeight=\'900\';" ' +
        'class="btn-pers-deuda" ' +
        'style="background:' + p.bg + ';color:' + p.color + ';border:2px solid ' + p.color + ';border-radius:10px;padding:8px 4px;font-size:10px;font-weight:700;cursor:pointer;text-transform:uppercase;">' +
        p.label +
      '</button>';
  });
  htmlPersonas += '</div>';
  htmlPersonas += '<div id="inputOtroNombre" style="display:none;margin-top:8px;">' +
    '<input type="text" id="nombreOtroDeuda" placeholder="Nombre de la persona..." ' +
    'style="width:100%;border:2px solid #e2e8f0;border-radius:10px;padding:8px;font-size:11px;font-weight:700;outline:none;box-sizing:border-box;">' +
  '</div>';

  const res1 = await Swal.fire({
    title: 'Nueva Deuda',
    html: htmlPersonas,
    showCancelButton: true,
    confirmButtonText: 'Siguiente',
    cancelButtonText: 'Cancelar',
    preConfirm: function() {
      const pid = window._personaDeudaSeleccionada;
      if (!pid) { Swal.showValidationMessage('Selecciona una persona'); return false; }
      if (pid === 'otro') {
        const nombre = document.getElementById('nombreOtroDeuda')?.value.trim();
        if (!nombre) { Swal.showValidationMessage('Escribe el nombre'); return false; }
        window._personaDeudaLabel = nombre;
      }
      return window._personaDeudaLabel || pid;
    },
    didOpen: function() {
      // Mostrar input de nombre cuando elige "otro"
      document.querySelectorAll('.btn-pers-deuda').forEach(function(btn) {
        btn.addEventListener('click', function() {
          const pid2 = window._personaDeudaSeleccionada;
          const inp = document.getElementById('inputOtroNombre');
          if (inp) inp.style.display = pid2 === 'otro' ? 'block' : 'none';
        });
      });
    }
  });
  if (!res1.isConfirmed) return;
  const personaLabel = res1.value;

  // Paso 2: monto y descripcion
  const res2 = await Swal.fire({
    title: 'Deuda de: ' + personaLabel,
    html:
      '<div style="display:flex;flex-direction:column;gap:10px;text-align:left;">' +
        '<div>' +
          '<label style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;">Monto ($)</label>' +
          '<input type="number" id="montoDeuda" step="0.01" min="0" placeholder="0.00" ' +
            'style="width:100%;border:2px solid #e2e8f0;border-radius:10px;padding:10px;font-size:18px;font-weight:900;outline:none;box-sizing:border-box;margin-top:4px;color:#1e293b;">' +
        '</div>' +
        '<div>' +
          '<label style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;">Descripcion</label>' +
          '<input type="text" id="descDeuda" placeholder="Ej: Prestamo efectivo, avance salario..." ' +
            'style="width:100%;border:2px solid #e2e8f0;border-radius:10px;padding:8px;font-size:11px;font-weight:700;outline:none;box-sizing:border-box;margin-top:4px;">' +
        '</div>' +
      '</div>',
    showCancelButton: true,
    confirmButtonText: 'Guardar Deuda',
    cancelButtonText: 'Atras',
    confirmButtonColor: '#dc2626',
    preConfirm: function() {
      const monto = parseFloat(document.getElementById('montoDeuda')?.value);
      if (!monto || monto <= 0) { Swal.showValidationMessage('Ingresa un monto valido'); return false; }
      return {
        monto: monto,
        descripcion: document.getElementById('descDeuda')?.value.trim() || ''
      };
    }
  });
  if (!res2.isConfirmed) return;

  const hoy = new Date();
  try {
    await addDoc(collection(db, "deudas"), {
      persona:      personaLabel,
      personaId:    window._personaDeudaSeleccionada || 'otro',
      monto:        res2.value.monto,
      descripcion:  res2.value.descripcion,
      estado:       'pendiente',
      fecha:        serverTimestamp(),
      fechaSimple:  hoy.getDate() + '/' + (hoy.getMonth()+1) + '/' + hoy.getFullYear()
    });
    window._personaDeudaSeleccionada = null;
    window._personaDeudaLabel = null;
    await Swal.fire({ icon:'success', title:'Deuda registrada', text: personaLabel + ': $' + res2.value.monto.toFixed(2), timer:2000, showConfirmButton:false });
    window.abrirModuloDeudas();
  } catch(e) { alert('Error guardando: ' + e.message); }
};

// =========================================================
// MÓDULO CASHEA
// =========================================================

// ─── Cargar comisión configurada ─────────────────────────
async function _getComisionCashea() {
  try {
    const snap = await getDoc(doc(db, 'configuracion', 'cashea'));
    if (snap.exists() && snap.data().comision != null)
      return parseFloat(snap.data().comision);
  } catch(e) { console.warn('[Cashea] Error leyendo comision de Firestore:', e); }
  return 4; // default 4%
}

// ─── Dashboard principal Cashea ───────────────────────────
// ─── Helper: ventas Cashea de una fecha ─────────────────────
async function _ventasCasheaDia(fechaSimple) {
  const [snapV, snapP] = await Promise.all([
    getDocs(query(collection(db,'consultas'),         where('fechaSimple','==',fechaSimple), where('formaPago','==','cashea'))),
    getDocs(query(collection(db,'servicios_estetica'),where('fechaSimple','==',fechaSimple), where('formaPago','==','cashea')))
  ]);
  const ventas = [];
  snapV.forEach(d => { const r=d.data(); ventas.push({ origen:'veterinaria', desc: r.servicio||'Consulta', monto: parseFloat(r.montoVenta||0) }); });
  snapP.forEach(d => { const r=d.data(); ventas.push({ origen:'peluqueria',  desc: r.servicio||'Estética',  monto: parseFloat(r.montoTotal||r.precio||0) }); });
  return ventas;
}

window.mostrarDashboardCashea = async () => {
  _tabFinanzas = 'cashea';
  const listaDiv = document.getElementById('listaReporte');
  if (!listaDiv) return;
  listaDiv.innerHTML = '<p style="text-align:center;padding:16px;font-size:10px;font-weight:900;color:#0f766e;">Cargando Cashea...</p>';

  const comision = await _getComisionCashea();
  const CLIENTE_PCT = 0.40; // 40% paga el cliente en tienda
  const CASHEA_PCT  = 0.60; // 60% financia Cashea

  // Cierres del período
  const fechas = _getFechasRango();
  let cierres = [];
  try {
    const snap = await getDocs(collection(db,'cashea_cierres'));
    snap.forEach(d => { const r=d.data(); if (fechas.includes(r.fechaSimple)) cierres.push({id:d.id,...r}); });
    cierres.sort((a,b) => (b.fechaSimple||'').localeCompare(a.fechaSimple||''));
  } catch(e) { console.error('Cashea cierres:', e); }

  // Cobros pendientes (cierres sin cobrar de cashea)
  let pendientes = [];
  try {
    const snap = await getDocs(query(collection(db,'cashea_cierres'), where('cobrado','==',false)));
    snap.forEach(d => pendientes.push({id:d.id,...d.data()}));
  } catch(e) {}

  // Totales del período
  let sumVenta=0, sumCliente=0, sumFinanciado=0, sumCobrado=0;
  cierres.forEach(r => {
    sumVenta      += parseFloat(r.totalVenta||0);
    sumCliente    += parseFloat(r.totalCliente||0);
    sumFinanciado += parseFloat(r.totalCashea||0);
    if (r.cobrado) sumCobrado += parseFloat(r.totalCashea||0);
  });
  const comMonto  = sumFinanciado * (comision/100);
  const netoEsperar = sumFinanciado - comMonto;
  const pendienteMonto = pendientes.reduce((s,r) => s + parseFloat(r.totalCashea||0), 0);

  const html = document.createElement('div');
  _renderCabecera(html, 'Cashea', '#0f766e');
  html.querySelectorAll('button[data-p]').forEach(b => {
    b.onclick = () => { _periodoActual = b.dataset.p; window.mostrarDashboardCashea(); };
    b.style.background = b.dataset.p === _periodoActual ? '#0f766e' : 'transparent';
  });

  // Cards resumen
  const cards = document.createElement('div');
  cards.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;';
  cards.innerHTML =
    _tarjeta('Total Vendido',      '$'+sumVenta.toFixed(2),      '#f0fdfa','#0f766e', _labelPeriodo()) +
    _tarjeta('Cobrado en tienda',  '$'+sumCliente.toFixed(2),    '#f0fdfa','#475569', '40% del cliente') +
    _tarjeta('Cashea debe pagar',  '$'+sumFinanciado.toFixed(2), '#f0fdfa','#0891b2', '60% financiado') +
    _tarjeta('Comisión '+comision+'%', '-$'+comMonto.toFixed(2), '#fef2f2','#dc2626', 'Sobre financiado') +
    '<div style="grid-column:1/-1;">'+_tarjeta('💰 Neto a recibir de Cashea','$'+netoEsperar.toFixed(2),'#ecfdf5','#16a34a','Financiado − Comisión')+'</div>';
  if (pendienteMonto > 0) {
    cards.innerHTML += '<div style="grid-column:1/-1;background:#fef3c7;border:2px solid #fcd34d;border-radius:12px;padding:10px;text-align:center;">' +
      '<p style="font-size:8px;font-weight:900;color:#92400e;text-transform:uppercase;margin:0 0 2px 0;">⚠️ Pendiente de cobro de Cashea</p>' +
      '<p style="font-size:20px;font-weight:900;color:#b45309;margin:0;font-family:monospace;">$'+pendienteMonto.toFixed(2)+'</p>' +
      '<p style="font-size:8px;color:#92400e;margin:2px 0 0 0;">'+pendientes.length+' cierre(s) sin cobrar</p>' +
    '</div>';
  }
  html.appendChild(cards);

  // Botones acción
  const acciones = document.createElement('div');
  acciones.style.cssText = 'display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;';
  acciones.innerHTML =
    '<button onclick="window.cierreDiarioCashea()" style="flex:1;padding:10px;border-radius:10px;border:none;background:#0f766e;color:#fff;font-size:10px;font-weight:900;cursor:pointer;min-width:140px;">🔒 Cierre del día</button>' +
    '<button onclick="window.cobrosMartesCashea()" style="flex:1;padding:10px;border-radius:10px;border:none;background:#0891b2;color:#fff;font-size:10px;font-weight:900;cursor:pointer;min-width:140px;">💳 Registrar cobro</button>' +
    '<button onclick="window.ajustarComisionCashea()" style="flex:1;padding:10px;border-radius:10px;border:none;background:#f1f5f9;color:#475569;font-size:10px;font-weight:900;cursor:pointer;min-width:120px;">⚙️ Comisión ('+comision+'%)</button>';
  html.appendChild(acciones);

  // Lista de cierres del período
  if (cierres.length === 0) {
    const vacio = document.createElement('p');
    vacio.style.cssText = 'text-align:center;color:#94a3b8;font-size:10px;font-weight:900;padding:20px;';
    vacio.textContent = 'Sin cierres para ' + _labelPeriodo();
    html.appendChild(vacio);
  } else {
    const tabla = document.createElement('div');
    tabla.style.cssText = 'overflow-x:auto;';
    let rows = '';
    cierres.forEach(r => {
      const fin  = parseFloat(r.totalCashea||0);
      const com  = fin * (comision/100);
      const neto = fin - com;
      const estadoBadge = r.cobrado
        ? '<span style="background:#dcfce7;color:#16a34a;font-size:7px;font-weight:900;padding:2px 6px;border-radius:10px;">✅ Cobrado</span>'
        : '<span style="background:#fef3c7;color:#b45309;font-size:7px;font-weight:900;padding:2px 6px;border-radius:10px;">⏳ Pendiente</span>';
      rows +=
        '<tr style="border-bottom:1px solid #f0fdfa;font-size:9px;">' +
        '<td style="padding:5px 6px;color:#64748b;">'                                          + (r.fechaSimple||'---') + '</td>' +
        '<td style="padding:5px 6px;font-weight:700;text-align:right;">$'                      + parseFloat(r.totalVenta||0).toFixed(2) + '</td>' +
        '<td style="padding:5px 6px;color:#475569;font-weight:700;text-align:right;">$'        + parseFloat(r.totalCliente||0).toFixed(2) + '</td>' +
        '<td style="padding:5px 6px;color:#0891b2;font-weight:700;text-align:right;">$'        + fin.toFixed(2) + '</td>' +
        '<td style="padding:5px 6px;color:#dc2626;text-align:right;">-$'                       + com.toFixed(2) + '</td>' +
        '<td style="padding:5px 6px;color:#16a34a;font-weight:900;text-align:right;">$'        + neto.toFixed(2) + '</td>' +
        '<td style="padding:5px 6px;text-align:center;">'                                      + estadoBadge + '</td>' +
        '<td style="padding:5px 6px;text-align:center;">' +
          (!r.cobrado ? '<button onclick="window._marcarCobradoCashea(\''+r.id+'\')" style="background:#ecfdf5;color:#16a34a;border:1px solid #86efac;border-radius:6px;padding:2px 7px;font-size:8px;font-weight:900;cursor:pointer;">💰</button> ' : '') +
          '<button onclick="window._verDetalleCierreCashea(\''+r.id+'\')" style="background:#eff6ff;color:#2563eb;border:1px solid #bfdbfe;border-radius:6px;padding:2px 7px;font-size:8px;font-weight:900;cursor:pointer;">📋</button>' +
        '</td>' +
        '</tr>';
    });
    tabla.innerHTML =
      '<table style="width:100%;border-collapse:collapse;">' +
        '<thead><tr style="background:#f0fdfa;font-size:8px;text-transform:uppercase;color:#0f766e;font-weight:900;">' +
          '<th style="padding:5px 6px;text-align:left;">Fecha</th>' +
          '<th style="padding:5px 6px;text-align:right;">Total</th>' +
          '<th style="padding:5px 6px;text-align:right;">Cliente 40%</th>' +
          '<th style="padding:5px 6px;text-align:right;">Cashea 60%</th>' +
          '<th style="padding:5px 6px;text-align:right;">Comisión</th>' +
          '<th style="padding:5px 6px;text-align:right;">Neto</th>' +
          '<th style="padding:5px 6px;text-align:center;">Estado</th>' +
          '<th style="padding:5px 6px;"></th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table>';
    html.appendChild(tabla);
  }

  listaDiv.innerHTML = '';
  listaDiv.appendChild(html);
};

// ─── CIERRE DIARIO CASHEA ─────────────────────────────────
window.cierreDiarioCashea = async () => {
  const comision    = await _getComisionCashea();
  const CLIENTE_PCT = 0.40;
  const CASHEA_PCT  = 0.60;

  // Fecha de hoy en formato venezolano
  const hoy = new Date();
  const fechaSimple = hoy.getDate()+'/'+(hoy.getMonth()+1)+'/'+hoy.getFullYear();

  // Verificar si ya existe cierre para hoy
  try {
    const snapExiste = await getDocs(query(collection(db,'cashea_cierres'), where('fechaSimple','==',fechaSimple)));
    if (!snapExiste.empty) {
      const conf = await Swal.fire({
        icon:'warning', title:'Ya existe un cierre para hoy',
        text:'¿Deseas reemplazarlo con los datos actuales?',
        showCancelButton:true, confirmButtonText:'Sí, reemplazar',
        cancelButtonText:'Cancelar', confirmButtonColor:'#0f766e'
      });
      if (!conf.isConfirmed) return;
      // Eliminar el existente
      for (const d of snapExiste.docs) await deleteDoc(doc(db,'cashea_cierres',d.id));
    }
  } catch(e) {}

  Swal.fire({ title:'🔍 Leyendo ventas Cashea...', allowOutsideClick:false, didOpen:()=>Swal.showLoading() });

  const ventas = await _ventasCasheaDia(fechaSimple);
  const totalVenta   = ventas.reduce((s,v) => s+v.monto, 0);
  const totalCliente = totalVenta * CLIENTE_PCT;
  const totalCashea  = totalVenta * CASHEA_PCT;
  const comMonto     = totalCashea * (comision/100);
  const netoEsperar  = totalCashea - comMonto;

  if (ventas.length === 0) {
    Swal.fire({ icon:'info', title:'Sin ventas Cashea hoy', text:'No se encontraron consultas ni servicios de peluquería pagados con Cashea hoy.', confirmButtonColor:'#0f766e' });
    return;
  }

  // Detalle por venta
  const detalleFilas = ventas.map(v =>
    `<tr style="border-bottom:1px solid #f0fdf4;font-size:9px;">
      <td style="padding:3px 6px;">${v.origen === 'veterinaria' ? '🏥' : '✂️'}</td>
      <td style="padding:3px 6px;" data-desc></td>
      <td style="padding:3px 6px;text-align:right;font-weight:700;">$${v.monto.toFixed(2)}</td>
      <td style="padding:3px 6px;text-align:right;color:#475569;">$${(v.monto*CLIENTE_PCT).toFixed(2)}</td>
      <td style="padding:3px 6px;text-align:right;color:#0891b2;">$${(v.monto*CASHEA_PCT).toFixed(2)}</td>
    </tr>`
  ).join('');

  const { isConfirmed } = await Swal.fire({
    title: `🔒 Cierre Cashea — ${fechaSimple}`,
    width: 560,
    html: `<div style="text-align:left;">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
        <div style="background:#f0fdfa;border-radius:10px;padding:8px;text-align:center;">
          <div style="font-size:8px;color:#64748b;font-weight:900;text-transform:uppercase;">Total Vendido</div>
          <div style="font-size:18px;font-weight:900;color:#0f766e;font-family:monospace;">$${totalVenta.toFixed(2)}</div>
        </div>
        <div style="background:#f8fafc;border-radius:10px;padding:8px;text-align:center;">
          <div style="font-size:8px;color:#64748b;font-weight:900;text-transform:uppercase;">Cliente pagó (40%)</div>
          <div style="font-size:18px;font-weight:900;color:#475569;font-family:monospace;">$${totalCliente.toFixed(2)}</div>
        </div>
        <div style="background:#eff6ff;border-radius:10px;padding:8px;text-align:center;">
          <div style="font-size:8px;color:#64748b;font-weight:900;text-transform:uppercase;">Cashea financia (60%)</div>
          <div style="font-size:18px;font-weight:900;color:#0891b2;font-family:monospace;">$${totalCashea.toFixed(2)}</div>
        </div>
      </div>
      <div style="background:#ecfdf5;border:2px solid #6ee7b7;border-radius:12px;padding:10px;text-align:center;margin-bottom:12px;">
        <div style="font-size:8px;color:#065f46;font-weight:900;text-transform:uppercase;">💰 Neto a recibir de Cashea (mar/mié)</div>
        <div style="font-size:24px;font-weight:900;color:#16a34a;font-family:monospace;">$${netoEsperar.toFixed(2)}</div>
        <div style="font-size:8px;color:#94a3b8;">$${totalCashea.toFixed(2)} − comisión ${comision}% ($${comMonto.toFixed(2)})</div>
      </div>
      <div style="max-height:200px;overflow-y:auto;">
        <table style="width:100%;border-collapse:collapse;" id="tbDetCierre">
          <thead><tr style="background:#f0fdfa;font-size:8px;text-transform:uppercase;color:#0f766e;font-weight:900;">
            <th style="padding:3px 6px;"></th>
            <th style="padding:3px 6px;text-align:left;">Servicio</th>
            <th style="padding:3px 6px;text-align:right;">Total</th>
            <th style="padding:3px 6px;text-align:right;">Cliente</th>
            <th style="padding:3px 6px;text-align:right;">Cashea</th>
          </tr></thead>
          <tbody>${detalleFilas}</tbody>
        </table>
      </div>
    </div>`,
    showCancelButton: true,
    confirmButtonText: '🔒 Confirmar cierre',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#0f766e',
    didOpen: () => {
      const rows = document.querySelectorAll('#tbDetCierre tbody tr');
      rows.forEach((tr, idx) => {
        const el = tr.querySelector('[data-desc]');
        if (el) el.textContent = ventas[idx]?.desc || '';
      });
    }
  });

  if (!isConfirmed) return;

  try {
    await addDoc(collection(db,'cashea_cierres'), {
      fechaSimple,
      totalVenta,
      totalCliente,
      totalCashea,
      comisionPct:   comision,
      comisionMonto: comMonto,
      netoEsperar,
      cantVentas:    ventas.length,
      detalle:       ventas,
      cobrado:       false,
      creadoEn:      serverTimestamp()
    });
    await Swal.fire({ icon:'success', title:'✅ Cierre registrado', html:`<b>$${totalCashea.toFixed(2)}</b> pendiente de cobro de Cashea.<br>Neto esperado: <b>$${netoEsperar.toFixed(2)}</b>`, timer:2500, showConfirmButton:false });
    window.mostrarDashboardCashea();
  } catch(e) { Swal.fire({ icon:'error', title:'Error', text: e.message }); }
};

// ─── REGISTRAR COBRO DE CASHEA (mar/mié) ──────────────────
window.cobrosMartesCashea = async () => {
  let pendientes = [];
  try {
    const snap = await getDocs(query(collection(db,'cashea_cierres'), where('cobrado','==',false)));
    snap.forEach(d => pendientes.push({id:d.id,...d.data()}));
    pendientes.sort((a,b) => (a.fechaSimple||'').localeCompare(b.fechaSimple||''));
  } catch(e) { alert('Error: '+e.message); return; }

  if (pendientes.length === 0) {
    Swal.fire({ icon:'info', title:'Sin cobros pendientes', text:'Todos los cierres de Cashea están cobrados.', confirmButtonColor:'#0f766e' }); return;
  }

  const totalPendiente = pendientes.reduce((s,r) => s + parseFloat(r.netoEsperar||0), 0);
  const filas = pendientes.map(r =>
    `<tr style="border-bottom:1px solid #f0fdf4;font-size:9px;">
      <td style="padding:4px 8px;"><input type="checkbox" class="chkPend" data-id="${r.id}" data-neto="${(r.netoEsperar||0).toFixed(2)}" checked></td>
      <td style="padding:4px 8px;color:#64748b;">${r.fechaSimple}</td>
      <td style="padding:4px 8px;text-align:right;color:#0891b2;font-weight:700;">$${parseFloat(r.totalCashea||0).toFixed(2)}</td>
      <td style="padding:4px 8px;text-align:right;color:#dc2626;">-$${parseFloat(r.comisionMonto||0).toFixed(2)}</td>
      <td style="padding:4px 8px;text-align:right;color:#16a34a;font-weight:900;">$${parseFloat(r.netoEsperar||0).toFixed(2)}</td>
    </tr>`
  ).join('');

  const { isConfirmed } = await Swal.fire({
    title: '💳 Registrar Cobro de Cashea',
    width: 520,
    html: `<div style="text-align:left;">
      <div style="background:#ecfdf5;border:2px solid #6ee7b7;border-radius:12px;padding:10px;text-align:center;margin-bottom:12px;">
        <div style="font-size:8px;color:#065f46;font-weight:900;text-transform:uppercase;">Total pendiente de cobro</div>
        <div style="font-size:26px;font-weight:900;color:#16a34a;font-family:monospace;">$${totalPendiente.toFixed(2)}</div>
      </div>
      <p style="font-size:9px;font-weight:900;color:#64748b;text-transform:uppercase;margin-bottom:6px;">Selecciona los cierres que Cashea pagó hoy:</p>
      <div style="max-height:250px;overflow-y:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr style="background:#f0fdfa;font-size:8px;text-transform:uppercase;color:#0f766e;font-weight:900;">
            <th style="padding:4px 8px;"></th>
            <th style="padding:4px 8px;text-align:left;">Fecha</th>
            <th style="padding:4px 8px;text-align:right;">Financiado</th>
            <th style="padding:4px 8px;text-align:right;">Comisión</th>
            <th style="padding:4px 8px;text-align:right;">Neto</th>
          </tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
    </div>`,
    showCancelButton: true,
    confirmButtonText: '✅ Marcar como cobrado',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#16a34a'
  });

  if (!isConfirmed) return;

  const seleccionados = [...document.querySelectorAll('.chkPend:checked')].map(el => el.dataset.id);
  if (!seleccionados.length) { Swal.fire({ icon:'info', title:'Ninguno seleccionado', timer:1500, showConfirmButton:false }); return; }

  const fechaCobro = new Date().getDate()+'/'+(new Date().getMonth()+1)+'/'+new Date().getFullYear();
  try {
    for (const id of seleccionados) {
      await updateDoc(doc(db,'cashea_cierres',id), { cobrado:true, fechaCobro, cobradoEn: serverTimestamp() });
    }
    await Swal.fire({ icon:'success', title:'✅ Cobro registrado', text: seleccionados.length+' cierre(s) marcados como cobrados.', timer:2000, showConfirmButton:false });
    window.mostrarDashboardCashea();
  } catch(e) { Swal.fire({ icon:'error', title:'Error', text: e.message }); }
};

// ─── Ver detalle de un cierre ─────────────────────────────
window._verDetalleCierreCashea = async (id) => {
  try {
    const snap = await getDoc(doc(db,'cashea_cierres',id));
    if (!snap.exists()) return;
    const r       = snap.data();
    const detalle = r.detalle || [];
    const filas   = detalle.map(v =>
      `<tr style="border-bottom:1px solid #f0fdf4;font-size:9px;">
        <td style="padding:3px 8px;">${v.origen==='veterinaria'?'🏥':'✂️'}</td>
        <td style="padding:3px 8px;" data-desc></td>
        <td style="padding:3px 8px;text-align:right;font-weight:700;">$${parseFloat(v.monto||0).toFixed(2)}</td>
        <td style="padding:3px 8px;text-align:right;color:#475569;">$${(parseFloat(v.monto||0)*0.4).toFixed(2)}</td>
        <td style="padding:3px 8px;text-align:right;color:#0891b2;">$${(parseFloat(v.monto||0)*0.6).toFixed(2)}</td>
      </tr>`
    ).join('');

    await Swal.fire({
      title: `📋 Cierre ${r.fechaSimple}`,
      width: 520,
      html: `<div style="text-align:left;">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
          <div style="background:#f0fdfa;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:7px;color:#64748b;font-weight:900;text-transform:uppercase;">Total</div>
            <div style="font-size:15px;font-weight:900;color:#0f766e;">$${parseFloat(r.totalVenta||0).toFixed(2)}</div>
          </div>
          <div style="background:#f8fafc;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:7px;color:#64748b;font-weight:900;text-transform:uppercase;">Cliente 40%</div>
            <div style="font-size:15px;font-weight:900;color:#475569;">$${parseFloat(r.totalCliente||0).toFixed(2)}</div>
          </div>
          <div style="background:#eff6ff;border-radius:8px;padding:8px;text-align:center;">
            <div style="font-size:7px;color:#64748b;font-weight:900;text-transform:uppercase;">Cashea 60%</div>
            <div style="font-size:15px;font-weight:900;color:#0891b2;">$${parseFloat(r.totalCashea||0).toFixed(2)}</div>
          </div>
        </div>
        <div style="background:${r.cobrado?'#f0fdf4':'#fef3c7'};border-radius:10px;padding:8px;text-align:center;margin-bottom:10px;">
          <div style="font-size:9px;font-weight:900;color:${r.cobrado?'#16a34a':'#b45309'};">
            ${r.cobrado ? '✅ Cobrado el '+r.fechaCobro : '⏳ Pendiente de cobro'}</div>
          <div style="font-size:18px;font-weight:900;color:${r.cobrado?'#16a34a':'#b45309'};font-family:monospace;">Neto: $${parseFloat(r.netoEsperar||0).toFixed(2)}</div>
        </div>
        <div style="max-height:200px;overflow-y:auto;">
          <table style="width:100%;border-collapse:collapse;" id="tbDetVer">
            <thead><tr style="background:#f0fdfa;font-size:8px;text-transform:uppercase;color:#0f766e;font-weight:900;">
              <th style="padding:3px 8px;"></th><th style="padding:3px 8px;text-align:left;">Servicio</th>
              <th style="padding:3px 8px;text-align:right;">Total</th>
              <th style="padding:3px 8px;text-align:right;">Cliente</th>
              <th style="padding:3px 8px;text-align:right;">Cashea</th>
            </tr></thead>
            <tbody>${filas}</tbody>
          </table>
        </div>
      </div>`,
      confirmButtonText:'Cerrar', confirmButtonColor:'#0f766e',
      didOpen: () => {
        document.querySelectorAll('#tbDetVer [data-desc]').forEach((el,i) => {
          el.textContent = detalle[i]?.desc || '';
        });
      }
    });
  } catch(e) { Swal.fire({ icon:'error', title:'Error', text: e.message }); }
};

window._marcarCobradoCashea = async (id) => {
  const fechaCobro = new Date().getDate()+'/'+(new Date().getMonth()+1)+'/'+new Date().getFullYear();
  const conf = await Swal.fire({ icon:'question', title:'¿Marcar como cobrado?', text:'Fecha de cobro: '+fechaCobro, showCancelButton:true, confirmButtonText:'Sí, cobrado', confirmButtonColor:'#16a34a' });
  if (!conf.isConfirmed) return;
  try {
    await updateDoc(doc(db,'cashea_cierres',id), { cobrado:true, fechaCobro, cobradoEn: serverTimestamp() });
    window.mostrarDashboardCashea();
  } catch(e) { alert('Error: '+e.message); }
};

// ─── Ajustar comisión Cashea ──────────────────────────────
window.ajustarComisionCashea = async () => {
  const actual = await _getComisionCashea();
  const { value } = await Swal.fire({
    title: '⚙️ Comisión Cashea',
    html:
      '<p style="font-size:11px;color:#64748b;margin-bottom:10px;">Porcentaje que cobra Cashea sobre el monto financiado.</p>' +
      '<input id="cs_com" type="number" step="0.1" min="0" max="50" value="'+actual+'" style="width:100%;border:2px solid #e2e8f0;border-radius:10px;padding:12px;font-size:20px;font-weight:900;text-align:center;outline:none;box-sizing:border-box;">'+
      '<p style="font-size:9px;color:#94a3b8;margin-top:6px;">Valor actual: '+actual+'%</p>',
    showCancelButton: true,
    confirmButtonText: 'Guardar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#0f766e',
    preConfirm: () => {
      const v = parseFloat(document.getElementById('cs_com')?.value);
      if (isNaN(v) || v < 0 || v > 50) { Swal.showValidationMessage('Ingresa un % válido entre 0 y 50'); return false; }
      return v;
    }
  });
  if (value == null) return;
  try {
    await setDoc(doc(db, 'configuracion', 'cashea'), { comision: value, actualizadoEn: serverTimestamp() }, { merge: true });
    await Swal.fire({ icon:'success', title:'✅ Comisión actualizada', text: value + '% sobre monto financiado', timer:1800, showConfirmButton:false });
    window.mostrarDashboardCashea();
  } catch(e) { alert('Error: ' + e.message); }
};


// modulo deudas incluido en finanzas.js
