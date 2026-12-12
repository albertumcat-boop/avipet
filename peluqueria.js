// =========================================================
// AVIPET — peluqueria.js  v4
// NUEVO: fotos de evidencia de llegada + historial por cédula
// =========================================================

import { db } from './firebase-config.js';
import {
  collection, addDoc, doc, getDoc, setDoc, updateDoc,
  deleteDoc, getDocs, query, where, orderBy, serverTimestamp,
  arrayUnion, limit, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const MASTER_KEY = () => window.MASTER_KEY_SISTEMA;

// ─── FOTOS DE EVIDENCIA (desde bitácora) ──────────────────
// Comprime imagen a base64 JPEG (igual que historia.js, sin Firebase Storage)
const _comprimirPelu = (file) => new Promise(res => {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = e => {
    const img = new Image(); img.src = e.target.result;
    img.onload = () => {
      const maxW = 900, q = 0.60;
      const c = document.createElement('canvas');
      let w = img.width, h = img.height;
      if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFF'; ctx.fillRect(0,0,w,h); ctx.drawImage(img,0,0,w,h);
      res(c.toDataURL('image/jpeg', q)); // base64, no blob
    };
    img.onerror = () => res(null);
  };
  reader.onerror = () => res(null);
});

// Abre modal de fotos desde la bitácora
window.abrirFotosBitacora = async (idDoc, telefono, paciente, duenio, condicion) => {
  // Cargar fotos existentes
  let fotosActuales = [];
  try {
    const snap = await getDoc(doc(db, 'servicios_estetica', idDoc));
    if (snap.exists()) fotosActuales = snap.data().fotosLlegada || [];
  } catch(e) {}

  const _renderGrid = (fotos, contenedor) => {
    contenedor.innerHTML = '';
    if (!fotos.length) {
      contenedor.innerHTML = '<p style="font-size:10px;color:#94a3b8;text-align:center;padding:12px;">Sin fotos aún</p>';
      return;
    }
    fotos.forEach((url, i) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;flex-shrink:0;';

      const img = document.createElement('img');
      img.src = url;
      img.style.cssText = 'height:80px;width:80px;object-fit:cover;border-radius:10px;border:2px solid #fbbf24;cursor:pointer;display:block;';
      img.onclick = () => Swal.fire({ imageUrl: url, showCloseButton: true, showConfirmButton: false, width: '90vw' });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.textContent = '✕';
      btnDel.style.cssText = 'position:absolute;top:3px;right:3px;width:20px;height:20px;background:#ef4444;color:#fff;border:none;border-radius:50%;font-size:10px;font-weight:900;cursor:pointer;line-height:1;padding:0;';
      btnDel.onclick = async (e) => {
        e.stopPropagation();
        const conf = await Swal.fire({
          title: '¿Eliminar esta foto?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Sí, eliminar',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#ef4444'
        });
        if (!conf.isConfirmed) return;
        fotosActuales.splice(i, 1);
        try {
          await updateDoc(doc(db, 'servicios_estetica', idDoc), {
            fotosLlegada: fotosActuales,
            fotosActualizadoEn: serverTimestamp()
          });
        } catch(e) { console.error('Error eliminando foto:', e); }
        _renderGrid(fotosActuales, contenedor);
        const status = document.getElementById('statusFotosBit');
        if (status) status.textContent = '🗑️ Foto eliminada';
      };

      wrap.appendChild(img);
      wrap.appendChild(btnDel);
      contenedor.appendChild(wrap);
    });
  };

  const htmlModal = `
    <div style="text-align:left;">
      <p style="font-size:10px;color:#92400e;font-weight:900;margin-bottom:8px;">🐾 ${paciente} — ${duenio}</p>
      ${condicion ? `<p style="font-size:9px;color:#b45309;background:#fef3c7;padding:6px 8px;border-radius:8px;margin-bottom:8px;">[!] ${condicion}</p>` : ''}
      <div id="gridFotosBit" style="display:flex;flex-wrap:wrap;gap:6px;min-height:40px;margin-bottom:12px;"></div>
      <div style="display:flex;gap:6px;">
        <label style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;background:#fffbeb;border:2px dashed #fbbf24;border-radius:12px;padding:10px;cursor:pointer;font-size:10px;font-weight:900;color:#d97706;text-transform:uppercase;">
          📷 Agregar fotos
          <input type="file" id="inputFotosBit" accept="image/*" multiple style="display:none;">
        </label>
        <button type="button" id="btnQrBit" style="flex:0 0 auto;background:#2563eb;color:#fff;border:none;border-radius:12px;padding:10px 12px;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;">📱 QR</button>
      </div>
      <div id="qrContainerBit" style="display:none;flex-direction:column;align-items:center;gap:6px;margin-top:10px;background:#fff;border:2px solid #93c5fd;border-radius:12px;padding:10px;">
        <div id="qrDivBit"></div>
        <p style="font-size:9px;color:#2563eb;font-weight:900;text-align:center;">Escanea con el teléfono del dueño/staff y toma la foto desde ahí</p>
      </div>
      <p id="statusFotosBit" style="font-size:9px;color:#64748b;text-align:center;margin-top:6px;min-height:14px;"></p>
    </div>`;

  let _unsubBitFoto = null;
  Swal.fire({
    title: '📷 Fotos de evidencia',
    html: htmlModal,
    showCancelButton: true,
    cancelButtonText: 'Cerrar',
    confirmButtonText: '📲 Enviar por WhatsApp',
    confirmButtonColor: '#16a34a',
    showDenyButton: false,
    didOpen: async () => {
      const grid = document.getElementById('gridFotosBit');
      _renderGrid(fotosActuales, grid);

      document.getElementById('inputFotosBit').addEventListener('change', async function() {
        const files = Array.from(this.files);
        if (!files.length) return;
        const status = document.getElementById('statusFotosBit');
        status.textContent = '⏳ Subiendo fotos...';
        const nuevasB64 = [];
        for (const file of files) {
          try {
            const b64 = await _comprimirPelu(file);
            if (b64) nuevasB64.push(b64);
          } catch(e) { console.error('Error comprimiendo foto:', e); }
        }
        if (nuevasB64.length) {
          fotosActuales = [...fotosActuales, ...nuevasB64];
          await updateDoc(doc(db, 'servicios_estetica', idDoc), {
            fotosLlegada: fotosActuales,
            fotosActualizadoEn: serverTimestamp()
          });
          _renderGrid(fotosActuales, grid);
          status.textContent = `✅ ${nuevasB64.length} foto(s) guardada(s)`;
        } else {
          status.textContent = '❌ No se procesaron las fotos. Intenta de nuevo.';
        }
        this.value = '';
      });

      // ─── QR para subir fotos desde el teléfono ───
      const sesionBit = 'bitacora_' + idDoc + '_' + Date.now();
      document.getElementById('btnQrBit').addEventListener('click', function() {
        const qrCont = document.getElementById('qrContainerBit');
        const qrDiv  = document.getElementById('qrDivBit');
        if (!qrDiv) return;
        qrDiv.innerHTML = '';
        const url = window.location.origin + window.location.pathname + '?mode=mobile&ci=' + sesionBit + '&tipo=bitacora';
        new QRCode(qrDiv, { text: url, width: 128, height: 128 });
        qrCont.style.display = 'flex';
        const inicio = new Date();
        const status = document.getElementById('statusFotosBit');
        if (status) status.textContent = '⏳ Esperando foto desde el teléfono...';

        if (_unsubBitFoto) _unsubBitFoto();
        const q = query(
          collection(db, 'transferencias_fotos'),
          where('ci', '==', sesionBit),
          where('tipo', '==', 'bitacora')
        );
        _unsubBitFoto = onSnapshot(q, async (snap) => {
          for (const docSnap of snap.docs) {
            const d = docSnap.data();
            if (!d.url) continue;
            if (d.fecha?.toDate && d.fecha.toDate() < inicio) continue;
            if (fotosActuales.includes(d.url)) continue;
            fotosActuales = [...fotosActuales, d.url];
            await updateDoc(doc(db, 'servicios_estetica', idDoc), {
              fotosLlegada: fotosActuales,
              fotosActualizadoEn: serverTimestamp()
            });
            const grid = document.getElementById('gridFotosBit');
            if (grid) _renderGrid(fotosActuales, grid);
            if (status) status.textContent = '✅ Foto recibida desde el teléfono';
            qrCont.style.display = 'none';
          }
        });
      });
    },
    willClose: () => {
      // limpiar listener al cerrar el modal
      try { if (typeof _unsubBitFoto === 'function') _unsubBitFoto(); } catch(e) {}
    }
  }).then(result => {
    if (result.isConfirmed) {
      // Enviar por WhatsApp con link al reporte de evidencia
      window._enviarFotosWhatsApp(telefono, paciente, duenio, condicion, fotosActuales, idDoc);
    }
  });
};

window._enviarFotosWhatsApp = async (telefonoRaw, paciente, duenio, condicion, fotos, idDoc) => {
  const tlf = (telefonoRaw || '').replace(/[\s\-().+]/g,'');
  const linkEvidencia = `https://avipet.vercel.app?evidencia=${idDoc}`;
  let msg = `🐾 Hola *${duenio}*, le informamos que *${paciente}* llegó hoy a AVIPET.\n\n`;
  if (condicion) msg += `📋 *Estado al llegar:* ${condicion}\n\n`;
  msg += `📷 *Ver reporte de llegada con fotos:*\n👉 ${linkEvidencia}\n\n`;
  msg += '_Este reporte queda registrado como evidencia del estado de la mascota al momento del ingreso. Para su tranquilidad y la nuestra._ 🐾\n— AVIPET';

  // Abrir WhatsApp directamente con el número y el mensaje+link de evidencia
  if (!tlf || tlf.length < 7) {
    Swal.fire({ icon:'warning', title:'Sin teléfono', text:'Este registro no tiene número de teléfono.', timer:2000, showConfirmButton:false });
    return;
  }
  // Crear <a> y hacer click directo para evitar bloqueo de popup
  const a = document.createElement('a');
  a.href = 'https://wa.me/' + tlf + '?text=' + encodeURIComponent(msg);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

// ─── GESTIÓN DE MASCOTAS EN FORMULARIO ───────────────────
window.agregarMascotaPelu = () => {
  const lista = document.getElementById('listaMascotasPelu');
  if (!lista) return;

  const filas = lista.querySelectorAll('.mascota-pelu-row');
  if (filas.length >= 10) { alert('Máximo 10 mascotas por registro.'); return; }

  const row = document.createElement('div');
  row.className = "mascota-pelu-row flex flex-col gap-1 mb-2 pb-2 border-b border-slate-100";
  row.innerHTML = `
    <div style="display:flex;gap:4px;align-items:center;width:100%;">
      <input type="text" placeholder="Nombre mascota"
             oninput="window.recalcularTotalPelu()"
             class="pelu-nombre flex-1 border-b border-slate-300 p-1 text-xs font-black text-blue-600 uppercase outline-none focus:border-blue-500 bg-transparent">
      <button type="button" onclick="this.closest('.mascota-pelu-row').remove();window.recalcularTotalPelu()"
              class="text-red-400 font-black text-lg hover:text-red-600 flex-shrink-0 leading-none">×</button>
    </div>
    <div style="display:flex;gap:4px;align-items:center;width:100%;">
      <input type="text" placeholder="Raza"
             class="pelu-raza flex-1 border-b border-slate-300 p-1 text-[10px] font-bold uppercase outline-none bg-transparent">
      <input type="text" placeholder="Especie"
             class="pelu-especie flex-1 border-b border-slate-300 p-1 text-[10px] font-bold uppercase outline-none bg-transparent">
      <input type="number" placeholder="$0" step="0.50" min="0"
             class="pelu-precio border-b border-slate-300 p-1 text-[10px] font-black text-emerald-700 outline-none bg-transparent text-right"
             style="width:52px;flex-shrink:0"
             oninput="window.recalcularTotalPelu()"
             title="Precio individual">
    </div>`;
  lista.appendChild(row);
};

// Leer todas las mascotas del formulario
function _leerMascotasPelu() {
  const filas = document.querySelectorAll('.mascota-pelu-row');
  const mascotas = [];
  filas.forEach(row => {
    const nombre  = row.querySelector('.pelu-nombre')?.value.trim().toUpperCase();
    const raza     = row.querySelector('.pelu-raza')?.value.trim()    || '';
    const especie  = row.querySelector('.pelu-especie')?.value.trim() || '';
    const precioI  = parseFloat(row.querySelector('.pelu-precio')?.value) || null;
    if (nombre) mascotas.push({ nombre, raza, especie, precioIndividual: precioI });
  });
  return mascotas;
}

// ─── 1. GUARDAR SERVICIO ───
window.guardarPeluqueriaPro = async () => {
  const val=(id)=>document.getElementById(id)?.value.trim()||"";
  const cedula=val('pCedula'),duenio=val('pDuenio'),telefono=val('pTelefono'),telefono2=val('pTelefono2'),direccion=val('pDireccion'),condicion=val('pCondicion');
  const base=parseFloat(document.getElementById('pTamano')?.value)||0,ajuste=parseFloat(val('pAjuste'))||0;
  const tipoServ=document.getElementById('pTipoServicio')?.value||"completo";
  let precioUnas=parseFloat(document.getElementById('pPrecioUnas')?.value);if(isNaN(precioUnas)||precioUnas<0)precioUnas=0;

  // ── Leer TODAS las mascotas del formulario ──
  const mascotas = _leerMascotasPelu();
  if (!cedula) { Swal.fire("[!] ATENCIÓN","La cédula es obligatoria.","warning"); return; }
  if (mascotas.length === 0) { Swal.fire("[!] ATENCIÓN","Agrega al menos una mascota.","warning"); return; }

  let precioFinal=tipoServ==='solo_unas'?precioUnas:(base+ajuste);
  const tieneAyu1=document.getElementById('pAyudante1')?.checked,tieneAyuExt=document.getElementById('pAyudanteExtra')?.checked,montoAyu1=parseFloat(document.getElementById('pMontoAyu1')?.value)||2;
  const extPeluqueros=(window._externosPelu||[]).filter(e=>e.rol==='peluquero');
  const extAyudantes=(window._externosPelu||[]).filter(e=>e.rol==='ayudante');
  const ADMIN_PORC=0.12;
  let pagoPelu=0,pagoAyu1=0,pagoAyuExt=0,ingresoAvipet=0;
  {const _adm=precioFinal*ADMIN_PORC,_res=precioFinal-_adm;
  if(tieneAyuExt){const nP=1+1+extPeluqueros.length;const sh=_res/(nP+1);pagoPelu=sh;pagoAyuExt=sh;ingresoAvipet=sh;}
  else{if(tieneAyu1){pagoPelu=(_res+montoAyu1)/2;ingresoAvipet=(_res-montoAyu1)/2;pagoAyu1=montoAyu1;}else{pagoPelu=_res/2;ingresoAvipet=_res/2;}}}

  // PIN — calcular total real sumando precios individuales
  const totalAcumulado = mascotas.reduce((sum, pet) => {
    return sum + (pet.precioIndividual !== null ? pet.precioIndividual : precioFinal);
  }, 0);
  const detallePin = mascotas.map(p => {
    const pr = p.precioIndividual !== null ? p.precioIndividual : precioFinal;
    return p.nombre + ': $' + pr.toFixed(2);
  }).join(' | ');
  const txtPin = '🔐 FIRMA EMPLEADO' +
    (mascotas.length > 1 ? '\n' + detallePin + '\nTotal: $' + totalAcumulado.toFixed(2) : '\nTotal: $' + totalAcumulado.toFixed(2)) +
    '\nPIN de empleado o clave maestra:';
  const pin=prompt(txtPin);if(!pin)return;
  await window._masterKeyReady;
  const empleadoInfo=await window.validarEmpleadoConPin(String(pin).trim());
  if(!empleadoInfo&&String(pin).trim()!==MASTER_KEY()){alert("❌ PIN incorrecto.");return;}
  const nombreEmpleado=empleadoInfo?empleadoInfo.nombre:"ADMIN_MASTER";

  // ── Forma de pago ─────────────────────────────────────────
  const { value: _fpPelu } = await Swal.fire({
    title: '💳 Forma de pago',
    html:
      '<div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">' +
        '<button id="fp_dolares"  style="padding:14px;border-radius:12px;border:2px solid #22c55e;background:#f0fdf4;font-size:13px;font-weight:900;cursor:pointer;color:#15803d;">💵 Dólares</button>' +
        '<button id="fp_movil"   style="padding:14px;border-radius:12px;border:2px solid #3b82f6;background:#eff6ff;font-size:13px;font-weight:900;cursor:pointer;color:#1d4ed8;">📲 Pago Móvil / Tarjeta</button>' +
        '<button id="fp_cashea"  style="padding:14px;border-radius:12px;border:2px solid #7c3aed;background:#faf5ff;font-size:13px;font-weight:900;cursor:pointer;color:#7c3aed;">🟣 Cashea</button>' +
      '</div>',
    showConfirmButton: false,
    showCancelButton: true,
    cancelButtonText: 'Cancelar',
    allowOutsideClick: false,
    didOpen: () => {
      const btns = document.querySelectorAll('#fp_dolares,#fp_movil,#fp_cashea');
      btns.forEach(b => b.addEventListener('click', function() {
        btns.forEach(x => { x.style.opacity = '0.4'; x.style.transform = ''; });
        this.style.opacity = '1';
        this.style.transform = 'scale(1.03)';
        Swal._pagoElegido = this.id.replace('fp_','');
        Swal.clickConfirm();
      }));
    },
    preConfirm: () => {
      const v = Swal._pagoElegido;
      if (!v) { Swal.showValidationMessage('Selecciona una forma de pago'); return false; }
      Swal._pagoElegido = null;
      return v;
    }
  });
  if (!_fpPelu) return;
  const _fpPeluLabel = { dolares:'Dólares', movil:'Pago Móvil / Tarjeta', cashea:'Cashea' }[_fpPelu] || _fpPelu;

  try{
    const ahora=new Date();
    const fechaSimple=`${ahora.getDate()}/${ahora.getMonth()+1}/${ahora.getFullYear()}`;
    const hora=ahora.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    const premios = [];

    // ── Crear un registro independiente por cada mascota ──
    // Calcular pago ayudante: $1 por perro (descuenta $1 a peluquera y $1 a Avipet)
    // Si precio < $10 (ej: corte de uñas) NO hay ayudante
    const cantConAyu = tieneAyu1 ? mascotas.length : 0;
    const totalAyu1  = cantConAyu * 1; // $1 por perro — sin multiplicar
    const descPeluPorPerro = tieneAyu1 ? 1 : 0; // $1 descontado a peluquera por perro

   for (const pet of mascotas) {
      const mascota = pet.nombre;
      const raza    = pet.raza;

      const idFid=`${cedula}-${mascota}`.toLowerCase().replace(/\s+/g,'');
      const fidRef=doc(db,"fidelidad_peluqueria",idFid);
      let visitas=0;
      try{const fidSnap=await getDoc(fidRef);visitas=fidSnap.exists()?(fidSnap.data().contador||0):0;}catch(_){}
      let nuevaVis=visitas+1;if(nuevaVis>10)nuevaVis=1;
      const esPremio=nuevaVis===10;
      if(esPremio) premios.push(mascota);

      // Precio: usar el individual si lo tiene, si no el precio general del formulario
      const precioEsta = pet.precioIndividual !== null ? pet.precioIndividual : precioFinal;

      // Recalcular comisiones con el precio individual
      const aplicaAyu1 = tieneAyu1 && precioEsta >= 10;
      let pagoPeluEsta=0, pagoAyu1Esta=0, pagoAyuExtEsta=0, ingresoAvipetEsta=0, cargoAdminEsta=0;
      const pagosExtEsta=[]; // {nombre, rol, pago} para cada externo
      {const _adm=precioEsta*0.12,_res=precioEsta-_adm; cargoAdminEsta=_adm;
      if(tieneAyuExt){
        const nP=1+1+extPeluqueros.length; const sh=_res/(nP+1);
        pagoPeluEsta=sh; pagoAyuExtEsta=sh; ingresoAvipetEsta=sh;
        extPeluqueros.forEach(e=>pagosExtEsta.push({nombre:e.nombre,rol:'peluquero',pago:sh}));
      } else {
        let fixedAyu=0;
        if(aplicaAyu1){ pagoAyu1Esta=2; fixedAyu+=2; }
        extAyudantes.forEach(e=>{
          const p=precioEsta>=10?2:0; pagosExtEsta.push({nombre:e.nombre,rol:'ayudante',pago:p}); fixedAyu+=p;
        });
        const pool=_res-fixedAyu; const nP=1+extPeluqueros.length; const sh=pool/(nP+1);
        pagoPeluEsta=sh; ingresoAvipetEsta=sh;
        extPeluqueros.forEach(e=>pagosExtEsta.push({nombre:e.nombre,rol:'peluquero',pago:sh}));
      }}
      // Adicional peluquera por baño de perro: +$1 (≤$45) o +$2 (>$45), descontado de Avipet
      const _esPerro = /perro|canino|dog/i.test(pet.especie||'');
      const adicionalPelu = _esPerro ? (precioEsta <= 45 ? 1 : 2) : 0;
      if (adicionalPelu > 0 && !esPremio) {
        pagoPeluEsta      = parseFloat((pagoPeluEsta   + adicionalPelu).toFixed(2));
        ingresoAvipetEsta = parseFloat((ingresoAvipetEsta - adicionalPelu).toFixed(2));
      }

      await addDoc(collection(db,"servicios_estetica"),{
        cedulaCliente:cedula,duenio,paciente:mascota,raza,especie:pet.especie||'',telefono,telefono2,direccion,condicion,
        precioTotal:precioEsta,visitaNumero:nuevaVis,
        fecha:serverTimestamp(),fechaSimple,hora,tipo:"PELUQUERIA",servicio:tipoServ,
        pagoPeluquera:pagoPeluEsta,pagoAyudante1:pagoAyu1Esta,pagoAyudanteExtra:pagoAyuExtEsta,
        cargoAdmin:cargoAdminEsta,adicionalPeluquera:adicionalPelu,
        ingresoAvipet:esPremio?0:ingresoAvipetEsta,
        externosPelu:pagosExtEsta,
        estatusPago:"pendiente",empleadoRegistro:nombreEmpleado,
        montoPagadoUSD:0,montoPagadoBS:0,modoPago:'',
        formaPago:_fpPelu,formaPagoLabel:_fpPeluLabel,
        fotosLlegada: []
      });

      await setDoc(fidRef,{
        contador:nuevaVis,ultimaVisita:serverTimestamp(),ultimaFechaSimple:fechaSimple,
        paciente:mascota,propietario:duenio,cedula,telefono,telefono2,
        historialVisitas:arrayUnion({visita:nuevaVis,fecha:fechaSimple,creadoEn:new Date()})
      },{merge:true});

      // Guardar datos del cliente para autorelleno futuro
      if (cedula) {
        const cedulaNorm = cedula.replace(/[.\-\s]/g,'').toUpperCase();
        await setDoc(doc(db,"pacientes_peluqueria", cedulaNorm), {
          cedula: cedulaNorm,
          propietario: duenio,
          telefono,
          telefono2,
          direccion,
          paciente: mascota,
          raza,
          ultimaVisita: serverTimestamp(),
          ultimaFechaSimple: fechaSimple
        }, { merge: true });
      }
    }

    // Mensaje de confirmación
    if (premios.length > 0) {
      await Swal.fire({icon:'success',title:'🎉 ¡VISITA #10 GRATIS!',
        text:`¡${premios.join(', ')} llegó a la visita #10!`,timer:3000,showConfirmButton:false});
    } else {
      const detalles = mascotas.map(p => {
        const pr = p.precioIndividual !== null ? p.precioIndividual : precioFinal;
        return `${p.nombre}: $${pr.toFixed(2)}`;
      }).join(' · ');
      const txt = mascotas.length > 1
        ? `${detalles} = $${totalAcumulado.toFixed(2)} total`
        : `${mascotas[0].nombre}: $${totalAcumulado.toFixed(2)}`;
      await Swal.fire({icon:'info',title:'✅ REGISTRO EXITOSO',text:txt,timer:2000,showConfirmButton:false});
    }

    await window.cargarBitacoraHoy();
    _limpiarPelu();
  }catch(e){
    console.error(e);
    const _esRed = !navigator.onLine || ['unavailable','client is offline','failed to fetch'].some(k=>String(e?.message||e?.code||'').toLowerCase().includes(k));
    if (_esRed) {
      Swal.fire({icon:'info',title:'📶 Sin internet',html:'<p style="font-size:12px;color:#475569;">Registro guardado localmente.<br><b>Se sincronizará automáticamente</b> cuando regrese la conexión.</p>',timer:3500,showConfirmButton:false});
      _limpiarPelu();
    } else {
      alert("❌ ERROR: "+e.message);
    }
  }
};

function _limpiarPelu(){
  ['pCedula','pDuenio','pNombre','pRaza','pAjuste','pCondicion','pTelefono','pDireccion']
    .forEach(id=>{const el=document.getElementById(id);if(el)el.value="";});
  const histDiv = document.getElementById('historialFotosPelu');
  if (histDiv) histDiv.classList.add('hidden');
  ['pTotalCobro','pResPeluquera','pResAyudante1','pResAyudanteExtra']
    .forEach(id=>{const el=document.getElementById(id);if(el)el.innerText="$ 0.00";});
  const a1=document.getElementById('pAyudante1');
  if(a1){a1.checked=true;a1.disabled=false;}
  const ayuExt=document.getElementById('pAyudanteExtra');if(ayuExt)ayuExt.checked=false;
  window._externosPelu=[];window._renderExternosPelu();

  // Limpiar lista de mascotas — dejar solo la primera fila vacía
  const lista=document.getElementById('listaMascotasPelu');
  if(lista){
    lista.innerHTML=`
      <div class="mascota-pelu-row flex flex-col gap-1 mb-1">
        <div style="display:flex;gap:4px;align-items:center;width:100%">
          <input type="text" placeholder="Nombre mascota"
                 class="pelu-nombre flex-1 border-b border-slate-300 p-1 text-xs font-black text-blue-600 uppercase outline-none focus:border-blue-500 bg-transparent">
        </div>
        <div style="display:flex;gap:4px;align-items:center;width:100%">
          <input type="text" placeholder="Raza"
                 class="pelu-raza flex-1 border-b border-slate-300 p-1 text-[10px] font-bold uppercase outline-none bg-transparent">
          <input type="text" placeholder="Especie"
                 class="pelu-especie flex-1 border-b border-slate-300 p-1 text-[10px] font-bold uppercase outline-none bg-transparent">
          <input type="number" placeholder="$0" step="0.50" min="0"
                 class="pelu-precio border-b border-slate-300 p-1 text-[10px] font-black text-emerald-700 outline-none bg-transparent text-right"
                 style="width:52px;flex-shrink:0"
                 oninput="window.recalcularTotalPelu()"
                 title="Precio individual">
        </div>
      </div>`;
  }
}

// ─── BUSCAR BITÁCORA POR FECHA ───────────────────────────
window.buscarBitacoraFecha = async () => {
  const inputFecha = document.getElementById('fechaBitacora');
  if (!inputFecha?.value) {
    Swal.fire({ icon:'warning', title:'Selecciona una fecha', timer:1500, showConfirmButton:false });
    return;
  }
  // Convertir de YYYY-MM-DD a D/M/YYYY
  const [yr, mo, dy] = inputFecha.value.split('-');
  const fechaSimple = parseInt(dy) + '/' + parseInt(mo) + '/' + yr;
  await _cargarBitacoraFecha(fechaSimple);
};

window.cargarBitacoraHoy = async () => {
  const hoy = new Date();
  const fechaSimple = hoy.getDate() + '/' + (hoy.getMonth()+1) + '/' + hoy.getFullYear();
  await _cargarBitacoraFecha(fechaSimple);
};

// ─── 2. BITÁCORA DEL DÍA ───
async function _cargarBitacoraFecha(fechaSimple) {
  const cuerpo=document.getElementById('bitacoraPeluqueriaHoy');if(!cuerpo)return;
  cuerpo.innerHTML=`<div class="col-span-full py-12 text-center border-2 border-dashed border-blue-200 rounded-2xl bg-blue-50/30"><p class="text-blue-500 text-[10px] font-black uppercase animate-pulse italic">⚙️ Cargando ${fechaSimple}...</p></div>`;
  try{
    const hoyS = fechaSimple;
    const snap=await getDocs(query(collection(db,"servicios_estetica"),where("fechaSimple","==",hoyS)));
    if(snap.empty){cuerpo.innerHTML=`<div class="col-span-full py-12 text-center border-2 border-dashed border-slate-300 rounded-2xl bg-white"><p class="text-slate-400 text-[9px] font-black uppercase italic tracking-widest">Sin servicios para esta fecha</p></div>`;return;}
    const registros=[];snap.forEach(d=>registros.push({id:d.id,...d.data()}));registros.sort((a,b)=>(a.fecha?.seconds||0)-(b.fecha?.seconds||0));cuerpo.innerHTML="";

    const banioCorte = registros.filter(d => d.servicio !== 'solo_unas');
    const soloUnas   = registros.filter(d => d.servicio === 'solo_unas');

    const _renderSeccion = (lista, titulo, color, emojiBg) => {
      const header = document.createElement('div');
      header.className = 'col-span-full mb-1 mt-3 first:mt-0';
      header.innerHTML = `<div class="flex items-center gap-2 px-2 py-1.5 rounded-xl ${emojiBg}">
        <span class="font-black text-[11px] uppercase ${color}">${titulo}</span>
        <span class="ml-auto font-black text-[11px] ${color}">${lista.length} perro${lista.length !== 1 ? 's' : ''}</span>
      </div>`;
      cuerpo.appendChild(header);

      if (!lista.length) {
        const vacío = document.createElement('div');
        vacío.className = 'col-span-full';
        vacío.innerHTML = `<p class="text-[9px] text-slate-400 italic text-center py-3">Sin registros en esta categoría</p>`;
        cuerpo.appendChild(vacío);
        return;
      }

      lista.forEach((d, i) => {
      const estatus=d.estatusPago||'pendiente';const pagado=estatus==='pagado';
      const tlf=d.telefono||"Sin teléfono";const tlf2=d.telefono2||"";const dir=d.direccion||"Sin dirección";
      let resumenPago="";if(pagado){
  const usd=parseFloat(d.montoPagadoUSD||0),bs=parseFloat(d.montoPagadoBS||0);
  const modo=d.modoPago||'';
  if(modo==='bs')
    resumenPago=`<span class="text-amber-700 font-black">🟡 $${bs.toFixed(2)} en Bs</span>`;
  else if(modo==='mixto')
    resumenPago=`<span class="text-slate-700 font-black">🔀 $${usd.toFixed(2)} USD + $${bs.toFixed(2)} Bs</span>`;
  else if(modo==='cashea'||(d.formaPago==='cashea'&&bs>0))
    resumenPago=`<span class="text-purple-700 font-black">🟣 $${bs.toFixed(2)} Cashea</span>`;
  else
    resumenPago=`<span class="text-emerald-700 font-black">💵 $${usd.toFixed(2)} USD</span>`;
}
      const card=document.createElement('div');card.className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm hover:border-blue-400 transition-all";
      card.innerHTML=`
        <div class="flex justify-between items-start mb-2"><span class="text-blue-600 font-black text-xs italic">#${i+1}</span><span class="text-[9px] font-bold text-slate-400 font-mono uppercase italic">${d.hora||'--:--'}</span></div>
        <div class="mb-2"><p class="font-black text-slate-800 uppercase text-xs leading-none tracking-tighter">${d.paciente||'---'}</p>${d.especie?`<p class="text-[9px] font-black text-purple-600 uppercase">${d.especie}</p>`:''} ${d.raza?`<p class="text-[9px] text-slate-400 italic">${d.raza}</p>`:''}<p class="text-[9px] text-blue-600 font-bold uppercase mt-0.5 italic">${d.servicio==='solo_unas'?'✂️ Uñas':'🛁 Baño y Corte'}</p></div>
        <div class="bg-slate-50 border border-slate-100 rounded-lg p-2 mb-2 space-y-0.5">
          <p class="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">👤 Propietario</p>
          <p class="text-[10px] font-bold text-slate-700">${d.duenio||'Cliente'}</p>
          <p class="text-[9px] text-slate-500">CI: <span class="font-bold text-slate-700">${d.cedulaCliente||'---'}</span></p>
          <p class="text-[9px] text-slate-500">📞 <span class="font-bold text-slate-700">${tlf}</span></p>
          ${tlf2?`<p class="text-[9px] text-slate-500">📞 <span class="font-bold text-slate-700">${tlf2}</span></p>`:''}
          <p class="text-[9px] text-slate-500">📍 <span class="font-bold text-slate-600">${dir}</span></p>
          ${d.condicion?`<p class="text-[9px] text-amber-600 italic mt-0.5">[!] ${d.condicion}</p>`:''}
          ${d.afeccion?`<p class="text-[9px] font-black text-red-600 mt-1 bg-red-50 rounded px-1 py-0.5">[!] Afeccion: ${d.afeccion}</p>`:''}
        </div>
        <div class="text-[8px] text-slate-400 font-black uppercase space-y-0.5 mb-2">
          <p>Empleado: <span class="text-slate-600">${d.empleadoRegistro||'N/D'}</span></p>
          <div class="flex items-center gap-1 flex-wrap">Pago: ${pagado?`<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[8px] font-black">✅ PAGADO</span> ${resumenPago}`:`<span class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[8px] font-black animate-pulse">⏳ PENDIENTE</span>`}</div>
        </div>
        <div class="flex justify-between items-center pt-2 border-t border-slate-100">
          <p class="text-sm font-black text-slate-800 font-mono">$${parseFloat(d.precioTotal||0).toFixed(2)}</p>
          <div class="flex gap-1 flex-wrap justify-end">
            <button type="button" onclick="window.togglePagoPeluqueria('${d.id}','${estatus}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase ${pagado?'bg-slate-200 text-slate-600':'bg-emerald-600 text-white'}">${pagado?'↩ Revertir':'💰 Pagar'}</button>
            ${d.mensajeEnviado?'<span id="badge-msg-'+d.id+'" style="font-size:8px;padding:2px 6px;border-radius:999px;background:#dcfce7;color:#15803d;border:1px solid #86efac;font-weight:900;">✅ Mensaje enviado</span>':'<span id="badge-msg-'+d.id+'" style="font-size:8px;padding:2px 6px;border-radius:999px;background:#f1f5f9;color:#94a3b8;font-weight:900;">Sin mensaje</span>'}
            <button type="button" onclick="window.abrirFotosBitacora('${d.id}','${(d.telefono||'').replace(/'/g,'')}','${(d.paciente||'').replace(/'/g,'')}','${(d.duenio||'').replace(/'/g,'')}','${(d.condicion||'').replace(/'/g,'').replace(/\n/g,' ')}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase ${(d.fotosLlegada&&d.fotosLlegada.length)?'bg-amber-400 text-white':'bg-amber-100 text-amber-700 hover:bg-amber-400 hover:text-white'} transition-all">📷 ${(d.fotosLlegada&&d.fotosLlegada.length)?d.fotosLlegada.length+' foto(s)':'Fotos'}</button>
            <button type="button" onclick="window._idServicioPelu='${d.id}';window.enviarMensajePelu('${(d.telefono||'').replace(/'/g,'')}','${(d.paciente||'').replace(/'/g,'')}','${(d.duenio||'').replace(/'/g,'')}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase bg-green-100 text-green-700 hover:bg-green-600 hover:text-white transition-all">📲 Msg 1</button>
            ${d.telefono2?`<button type="button" onclick="window._idServicioPelu='${d.id}';window.enviarMensajePelu('${(d.telefono2||'').replace(/'/g,'')}','${(d.paciente||'').replace(/'/g,'')}','${(d.duenio||'').replace(/'/g,'')}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase bg-green-100 text-green-700 hover:bg-green-600 hover:text-white transition-all">📲 Msg 2</button>`:''}
            <button type="button" onclick="window.marcarEntregadoPelu('${d.id}','${(d.paciente||'').replace(/'/g,'')}','${estatus}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase ${d.entregado?'bg-slate-200 text-slate-500':'bg-amber-100 text-amber-700 hover:bg-amber-500 hover:text-white'} transition-all">${d.entregado?'✅ Entregado':'🐕 Entregar'}</button>
            <button type="button" onclick="window.editarAfeccionBitacora('${d.id}','${(d.paciente||'').replace(/'/g,'')}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase ${d.afeccion?'bg-orange-100 text-orange-700 hover:bg-orange-500 hover:text-white':'bg-slate-100 text-slate-500 hover:bg-slate-500 hover:text-white'} transition-all">[E] ${d.afeccion?'Afeccion':'Nota'}</button>
            <button type="button" onclick="window.eliminarRegistroBitacora('${d.id}','${(d.paciente||'').replace(/'/g,'')}')" class="text-[8px] px-2 py-1 rounded-lg font-black uppercase bg-red-100 text-red-600 hover:bg-red-600 hover:text-white transition-all">🗑</button>
          </div>
        </div>`;
      cuerpo.appendChild(card);

      // Miniaturas de fotos debajo de la info, encima de los botones
      if (d.fotosLlegada && d.fotosLlegada.length) {
        const strip = document.createElement('div');
        strip.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 8px 0;';
        d.fotosLlegada.slice(0, 6).forEach(url => {
          const img = document.createElement('img');
          img.src = url;
          img.style.cssText = 'width:44px;height:44px;object-fit:cover;border-radius:8px;border:2px solid #fbbf24;cursor:pointer;flex-shrink:0;';
          img.addEventListener('click', () => Swal.fire({ imageUrl: url, showCloseButton: true, showConfirmButton: false, width: '90vw' }));
          strip.appendChild(img);
        });
        if (d.fotosLlegada.length > 6) {
          const more = document.createElement('div');
          more.style.cssText = 'width:44px;height:44px;border-radius:8px;border:2px solid #fbbf24;background:#fef3c7;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;color:#d97706;cursor:pointer;';
          more.textContent = '+' + (d.fotosLlegada.length - 6);
          more.addEventListener('click', () => window.abrirFotosBitacora(d.id, d.telefono||'', d.paciente||'', d.duenio||'', (d.condicion||'').replace(/\n/g,' ')));
          strip.appendChild(more);
        }
        const botonesRow = card.querySelector('.flex.justify-between');
        if (botonesRow) card.insertBefore(strip, botonesRow);
        else card.appendChild(strip);
      }
      }); // fin lista.forEach
    }; // fin _renderSeccion

    _renderSeccion(banioCorte, '🛁 Baño y Corte', 'text-blue-700', 'bg-blue-50 border border-blue-200');
    _renderSeccion(soloUnas,   '💅 Corte de Uñas', 'text-purple-700', 'bg-purple-50 border border-purple-200');

  }catch(e){console.error("Error bitácora:",e);cuerpo.innerHTML=`<div class="col-span-full py-12 text-center border-2 border-red-100 rounded-2xl bg-red-50"><p class="text-red-500 text-[9px] font-black uppercase italic">❌ Error de conexión</p></div>`;}
};

// ─── EDITAR AFECCIÓN EN BITÁCORA ───
window.editarAfeccionBitacora = async (idDoc, nombreMascota) => {
  // Cargar afeccion actual desde Firebase
  let afeccionActual = '';
  try {
    const snapAf = await getDoc(doc(db, "servicios_estetica", idDoc));
    if (snapAf.exists()) afeccionActual = snapAf.data().afeccion || '';
  } catch(e) {}
  const res = await Swal.fire({
    title: '[E] Afeccion / Nota: ' + nombreMascota,
    html:
      '<div style="text-align:left;">' +
      '<p style="font-size:10px;color:#64748b;margin-bottom:8px;">Registra cualquier afección en piel, herida, pulgas, etc. que se encontró durante el servicio. Aparecerá en el mensaje al dueño.</p>' +
      '<textarea id="inp_afeccion" rows="4" placeholder="Ej: Se encontró dermatitis en el lomo, parásitos en la oreja derecha..." style="width:100%;border:2px solid #e2e8f0;border-radius:10px;padding:8px;font-size:12px;font-weight:700;outline:none;box-sizing:border-box;resize:vertical;">' + (afeccionActual||'') + '</textarea>' +
      '</div>',
    showCancelButton: true,
    confirmButtonText: 'Guardar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#f97316',
    showDenyButton: afeccionActual ? true : false,
    denyButtonText: 'Borrar nota',
    denyButtonColor: '#94a3b8',
    preConfirm: function() {
      return document.getElementById('inp_afeccion')?.value.trim() || '';
    }
  });

  if (res.isDismissed) return;

  const nuevaAfeccion = res.isDenied ? '' : (res.value || '');

  try {
    await updateDoc(doc(db, "servicios_estetica", idDoc), {
      afeccion: nuevaAfeccion,
      afeccionFecha: nuevaAfeccion ? serverTimestamp() : null
    });
    await Swal.fire({
      icon: nuevaAfeccion ? 'warning' : 'success',
      title: nuevaAfeccion ? 'Afeccion registrada' : 'Nota eliminada',
      html: nuevaAfeccion ? '<b>' + nombreMascota + '</b>: ' + nuevaAfeccion : 'La nota fue eliminada.',
      timer: 2000, showConfirmButton: false
    });
    await window.cargarBitacoraHoy();
  } catch(e) { console.error(e); alert('Error: ' + e.message); }
};

// ─── 3. ELIMINAR REGISTRO ───
window.eliminarRegistroBitacora=async(idDoc,nombreMascota)=>{const clave=prompt(`🔐 Eliminar registro de: "${nombreMascota}"\nCLAVE MAESTRA:`);if(!clave)return;await window._masterKeyReady;if(clave.trim()!==MASTER_KEY()){alert("🚫 Clave incorrecta.");return;}if(!confirm(`[!] Eliminar permanentemente "${nombreMascota}".\n¿Confirmas?`))return;try{await deleteDoc(doc(db,"servicios_estetica",idDoc));if(typeof window.registrarLogAuditoria==='function')await window.registrarLogAuditoria("ELIMINACIÓN PELUQUERÍA",`Eliminó ${nombreMascota}`);alert(`✅ Eliminado.`);await window.cargarBitacoraHoy();}catch(e){console.error(e);alert("❌ Error: "+e.message);}};

// ─── 4. TOGGLE PAGO MIXTO ───
window.togglePagoPeluqueria = async (idServicio, estatusActual) => {
  const estabaPagado = estatusActual === 'pagado';

  if (!estabaPagado) {
    const snap = await getDoc(doc(db, "servicios_estetica", idServicio));
    if (!snap.exists()) return;
    const precioTotal = parseFloat(snap.data().precioTotal || 0);

    // ── PASO 1: Elegir modalidad de pago ──
    const modalidad = await Swal.fire({
      title: '💰 ¿Cómo pagó el cliente?',
      html: `
        <p class="text-[11px] text-slate-500 mb-4">Total a cobrar: <b class="text-slate-800 text-base">$${precioTotal.toFixed(2)}</b></p>
        <div class="flex flex-col gap-3">
          <button type="button" id="btnPagoUSD"
                  onclick="window._selPago('usd')"
                  class="w-full py-4 rounded-2xl border-2 border-blue-200 bg-blue-50 font-black text-sm text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all">
            💵 Todo en Dólares (USD)
          </button>
          <button type="button" id="btnPagoBS"
                  onclick="window._selPago('bs')"
                  class="w-full py-4 rounded-2xl border-2 border-amber-200 bg-amber-50 font-black text-sm text-amber-700 hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-all">
            🟡 Todo en Bolívares (Bs)
          </button>
          <button type="button" id="btnPagoMixto"
                  onclick="window._selPago('mixto')"
                  class="w-full py-4 rounded-2xl border-2 border-slate-200 bg-slate-50 font-black text-sm text-slate-600 hover:bg-slate-600 hover:text-white hover:border-slate-600 transition-all">
            🔀 Pago Mixto (USD + Bs)
          </button>
          <button type="button" id="btnPagoCashea"
                  onclick="window._selPago('cashea')"
                  class="w-full py-4 rounded-2xl border-2 border-purple-200 bg-purple-50 font-black text-sm text-purple-700 hover:bg-purple-600 hover:text-white hover:border-purple-600 transition-all">
            🟣 Cashea
          </button>
        </div>`,
      showConfirmButton: false,
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        window._selPago = (modo) => {
          window._modoPago = modo;
          Swal.clickConfirm();
        };
        // Hack para que el botón cancelar funcione sin confirmButton
        document.querySelector('.swal2-cancel').onclick = () => Swal.close();
      }
    });

    if (!modalidad.isConfirmed && !window._modoPago) return;
    const modo = window._modoPago;
    window._modoPago = null;
    if (!modo) return;

    // ── PASO 2: Ingresar monto (siempre en USD) ──
    const labelModo = modo === 'usd'    ? '💵 Monto en Dólares ($)' :
                      modo === 'bs'     ? '🟡 Monto en Dólares ($ equivalente en Bs)' :
                      modo === 'cashea' ? '🟣 Monto en Bolívares ($ equivalente) vía Cashea' :
                                         '💵 Cuánto pagó en USD';
    const labelModo2 = modo === 'mixto' ? '🟡 Cuánto pagó en Bs (monto en $)' : '';

    let htmlMonto = `
      <p class="text-[10px] text-slate-400 mb-3">Total: <b class="text-slate-700">$${precioTotal.toFixed(2)}</b></p>
      <div class="space-y-3 text-left">
        <div>
          <label class="text-[9px] font-black text-slate-500 uppercase block mb-1">${labelModo}</label>
          <input type="number" id="swal_monto1" step="0.50" min="0" placeholder="0.00"
                 class="w-full border-2 border-slate-200 rounded-xl px-3 py-3 text-lg font-black text-slate-800 outline-none focus:border-blue-500">
        </div>`;

    if (modo === 'mixto') {
      htmlMonto += `
        <div>
          <label class="text-[9px] font-black text-slate-500 uppercase block mb-1">${labelModo2}</label>
          <input type="number" id="swal_monto2" step="0.50" min="0" placeholder="0.00"
                 class="w-full border-2 border-slate-200 rounded-xl px-3 py-3 text-lg font-black text-slate-800 outline-none focus:border-amber-500">
        </div>`;
    }
    htmlMonto += '</div>';

    const titulos = { usd: '💵 Pago en Dólares', bs: '🟡 Pago en Bolívares', mixto: '🔀 Pago Mixto', cashea: '🟣 Pago Cashea' };

    const resMonto = await Swal.fire({
      title: titulos[modo],
      html: htmlMonto,
      showCancelButton: true,
      confirmButtonText: '✅ Confirmar Pago',
      cancelButtonText: '← Atrás',
      confirmButtonColor: '#16a34a',
      preConfirm: () => {
        const m1 = parseFloat(document.getElementById('swal_monto1')?.value) || 0;
        const m2 = modo === 'mixto' ? parseFloat(document.getElementById('swal_monto2')?.value) || 0 : 0;
        if (m1 <= 0 && m2 <= 0) { Swal.showValidationMessage('[!] Ingresa al menos un monto.'); return false; }
        return { m1, m2 };
      }
    });

    if (!resMonto.isConfirmed) return;
    const { m1, m2 } = resMonto.value;

    // Guardar según modalidad:
    // montoPagadoUSD = monto pagado en dólares físicos
    // montoPagadoBS  = monto (en $) pagado en bolívares
    // modoPago       = 'usd' | 'bs' | 'mixto'
    let guardar = { modoPago: modo };
    let txtConfirm = '';

    if (modo === 'usd') {
      guardar.montoPagadoUSD = m1;
      guardar.montoPagadoBS  = 0;
      txtConfirm = `$${m1.toFixed(2)} en Dólares`;
    } else if (modo === 'bs') {
      guardar.montoPagadoUSD = 0;
      guardar.montoPagadoBS  = m1;
      txtConfirm = `$${m1.toFixed(2)} en Bolívares`;
    } else if (modo === 'cashea') {
      guardar.montoPagadoUSD = 0;
      guardar.montoPagadoBS  = m1;
      guardar.formaPago = 'cashea';
      txtConfirm = `$${m1.toFixed(2)} vía Cashea (Bs)`;
    } else {
      guardar.montoPagadoUSD = m1;
      guardar.montoPagadoBS  = m2;
      txtConfirm = `$${m1.toFixed(2)} USD + $${m2.toFixed(2)} en Bs`;
    }

    // Calcular monto total real cobrado
    const montoRealCobrado = (guardar.montoPagadoUSD || 0) + (guardar.montoPagadoBS || 0);

    // Si el monto cobrado es diferente al precio original, recalcular comisiones
    let actualizaciones = {};
    if (Math.abs(montoRealCobrado - precioTotal) > 0.01) {
      // Leer datos actuales del servicio para obtener los porcentajes
      const snapActual = await getDoc(doc(db, "servicios_estetica", idServicio));
      const datosActuales = snapActual.data() || {};
      const porcPelu = datosActuales.pagoPeluquera > 0 ? datosActuales.pagoPeluquera / precioTotal : 0.40;
      const tieneAyu = (datosActuales.pagoAyudante1 || 0) > 0;

      const nuevoPagoPelu = montoRealCobrado * porcPelu - (tieneAyu && montoRealCobrado >= 10 ? 1 : 0);
      const nuevoIngresoAvipet = montoRealCobrado - nuevoPagoPelu - (tieneAyu && montoRealCobrado >= 10 ? 1 : 0) - (datosActuales.pagoAyudanteExtra || 0);

      actualizaciones = {
        pagoPeluquera:  parseFloat(nuevoPagoPelu.toFixed(2)),
        ingresoAvipet:  parseFloat(nuevoIngresoAvipet.toFixed(2)),
      };
    }

    try {
      await updateDoc(doc(db, "servicios_estetica", idServicio), {
        estatusPago: 'pagado',
        precioTotalOriginal: precioTotal,
        precioTotal: montoRealCobrado,
        ...guardar,
        ...actualizaciones,
        actualizadoEn: serverTimestamp()
      });
      await window.cargarBitacoraHoy();
      await Swal.fire({ icon: 'success', title: '✅ Pago registrado', text: txtConfirm, timer: 2000, showConfirmButton: false });
    } catch (e) { console.error(e); alert("❌ Error: " + e.message); }

  } else {
    // Revertir
    const res = await Swal.fire({
      title: '↩ Revertir Pago', text: '¿Marcar como PENDIENTE?',
      icon: 'warning', showCancelButton: true,
      confirmButtonText: 'Sí', cancelButtonText: 'Cancelar'
    });
    if (!res.isConfirmed) return;
    try {
      await updateDoc(doc(db, "servicios_estetica", idServicio), {
        estatusPago: 'pendiente', montoPagadoUSD: 0, montoPagadoBS: 0,
        modoPago: '', actualizadoEn: serverTimestamp()
      });
      await window.cargarBitacoraHoy();
      await Swal.fire({ icon: 'info', title: 'Marcado como pendiente', timer: 1400, showConfirmButton: false });
    } catch (e) { console.error(e); alert("❌ Error: " + e.message); }
  }
};

// ─── 5. ENVIAR MENSAJE WHATSAPP DESDE BITÁCORA ───
window.enviarMensajePelu = async (telefonoRaw, mascota, duenio) => {
  if (!telefonoRaw || telefonoRaw.length < 7) {
    Swal.fire({ icon:'warning', title:'Sin teléfono', text:'Este registro no tiene número registrado.', timer:2000, showConfirmButton:false });
    return;
  }

  // Limpiar y formatear teléfono
  let tlf = telefonoRaw.replace(/\D/g,'');
  if (tlf.startsWith('0')) tlf = '58' + tlf.substring(1);
  if (!tlf.startsWith('58') && tlf.length === 10) tlf = '58' + tlf;

  // Elegir tipo de mensaje
  var htmlMsg = '<p style="font-size:11px;color:#64748b;margin-bottom:12px;">Para: <b>' + duenio + '</b> · ' + mascota + '</p>';
  htmlMsg += '<div style="display:flex;flex-direction:column;gap:8px;">';
  htmlMsg += '<button id="msgPelu1" type="button" style="width:100%;padding:12px;border-radius:12px;border:2px solid #bbf7d0;background:#f0fdf4;font-weight:900;font-size:11px;color:#15803d;cursor:pointer;">🐕 Lista para retirar</button>';
  htmlMsg += '<button id="msgPelu2" type="button" style="width:100%;padding:12px;border-radius:12px;border:2px solid #bfdbfe;background:#eff6ff;font-weight:900;font-size:11px;color:#1d4ed8;cursor:pointer;">📅 Recordatorio próxima visita</button>';
  htmlMsg += '<button id="msgPelu3" type="button" style="width:100%;padding:12px;border-radius:12px;border:2px solid #e9d5ff;background:#faf5ff;font-weight:900;font-size:11px;color:#7c3aed;cursor:pointer;">[E] Mensaje personalizado</button>';
  htmlMsg += '</div>';

  const res = await Swal.fire({
    title: '📲 Enviar Mensaje',
    html: htmlMsg,
    showConfirmButton: false,
    showCancelButton: true,
    cancelButtonText: 'Cancelar',
    didOpen: function() {
      document.getElementById('msgPelu1').addEventListener('click', function() { window._tipoMsgPelu=1; Swal.clickConfirm(); });
      document.getElementById('msgPelu2').addEventListener('click', function() { window._tipoMsgPelu=2; Swal.clickConfirm(); });
      document.getElementById('msgPelu3').addEventListener('click', function() { window._tipoMsgPelu=3; Swal.clickConfirm(); });
    }
  });

  if (res.isDismissed) return;
  const tipo = window._tipoMsgPelu || 1;
  window._tipoMsgPelu = null;

  let mensaje = '';

  if (tipo === 1) {
    // Lista para retirar
    // Cargar afección si existe
    let afeccionMsg = '';
    try {
      if (window._idServicioPelu) {
        const snapAf = await getDoc(doc(db,"servicios_estetica",window._idServicioPelu));
        if (snapAf.exists() && snapAf.data().afeccion) {
          afeccionMsg = '\n\n[!] *Nota importante:* ' + snapAf.data().afeccion + '. Te recomendamos pasar por nuestra area de veterinaria para que el Doctor evalue a tu mascota.';
        }
      }
    } catch(e) {}
    mensaje = "🐾 Hola " + duenio + ", te informamos que *" + mascota + "* ya está lista para ser retirada en *AVIPET*. ✂️ ¡Te esperamos! 🐕\n\n📌 *Recuerda* que contamos con espacio limitado. Pasada *1 hora* desde este mensaje se aplicará un recargo de *$5 por hora* adicional de estadía. Ten en cuenta que las mascotas pueden estresarse y ensuciarse con sus necesidades, lo que requeriría bañarla nuevamente y aumentaría el cobro extra." + (afeccionMsg ? "\n\n" + afeccionMsg : "") + "\n\n📍 Av. Fco. de Miranda, Sector Buena Vista, Petare.";

  } else if (tipo === 2) {
    // Recordatorio próxima visita
    mensaje = "🐾 Hola " + duenio + ", te recordamos que *" + mascota + "* ya está próxima para su siguiente visita de estética en *AVIPET*. \n\n✂️ ¡Escríbenos para agendar tu cita! \n\n📍 Av. Fco. de Miranda, Sector Buena Vista, Petare.";

  } else {
    // Mensaje personalizado
    const custom = await Swal.fire({
      title: '[E] Escribe tu mensaje',
      input: 'textarea',
      inputPlaceholder: 'Escribe aquí el mensaje para el cliente...',
      inputAttributes: { rows: 4 },
      showCancelButton: true,
      confirmButtonText: 'Enviar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#16a34a'
    });
    if (!custom.isConfirmed || !custom.value) return;
    mensaje = custom.value;
  }

  window.open('https://wa.me/' + tlf + '?text=' + encodeURIComponent(mensaje), '_blank');

  // Si es mensaje de "lista para retirar", marcar en Firebase y actualizar card
  if (tipo === 1 && window._idServicioPelu) {
    try {
      await updateDoc(doc(db, "servicios_estetica", window._idServicioPelu), {
        mensajeEnviado: true,
        fechaMensaje: serverTimestamp()
      });
      // Actualizar el badge en la card
      const badge = document.getElementById('badge-msg-' + window._idServicioPelu);
      if (badge) {
        badge.textContent = '✅ Mensaje enviado';
        badge.style.background = '#dcfce7';
        badge.style.color = '#15803d';
        badge.style.border = '1px solid #86efac';
      }
    } catch(e) { console.warn(e); }
  }
  window._idServicioPelu = null;
};

// ─── 5. IMPRIMIR RECIBO DESDE BITÁCORA ───
// ─── MARCAR ENTREGADO ────────────────────────────────────
window.marcarEntregadoPelu = async (idServicio, mascota, estatusActual) => {
  const yaEntregado = estatusActual === 'entregado' || document.querySelector('[data-id="'+idServicio+'"]')?.dataset.entregado === 'true';

  if (yaEntregado) {
    // Revertir entrega
    const res = await Swal.fire({
      title: '↩ Revertir entrega',
      html: '<p style="font-size:11px;">¿Marcar <b>' + mascota + '</b> como NO entregado?</p>',
      icon: 'question', showCancelButton: true,
      confirmButtonText: 'Sí, revertir', cancelButtonText: 'Cancelar'
    });
    if (!res.isConfirmed) return;
    await updateDoc(doc(db, "servicios_estetica", idServicio), { entregado: false, fechaEntrega: null });
  } else {
    // Marcar como entregado
    await updateDoc(doc(db, "servicios_estetica", idServicio), {
      entregado: true,
      fechaEntrega: serverTimestamp()
    });
    await Swal.fire({
      icon: 'success', title: '✅ Entregado',
      html: '<b>' + mascota + '</b> marcada como entregada',
      timer: 1800, showConfirmButton: false
    });
  }
  // Recargar bitácora
  window.cargarBitacoraHoy();
};

window.imprimirReciboPelu = async (idServicio) => {
  try{
    const snap=await getDoc(doc(db,"servicios_estetica",idServicio));if(!snap.exists())return;
    const d=snap.data();
    const usd=parseFloat(d.montoPagadoUSD||0),bs=parseFloat(d.montoPagadoBS||0);
    const modo=d.modoPago||'';
    let pagoStr='PENDIENTE';
    if(d.estatusPago==='pagado'){
      if(modo==='bs') pagoStr=`🟡 $${bs.toFixed(2)} en Bolívares`;
      else if(modo==='mixto') pagoStr=`🔀 $${usd.toFixed(2)} USD + $${bs.toFixed(2)} en Bs`;
      else pagoStr=`💵 $${usd.toFixed(2)} Dólares`;
    }
    // Para pago mixto calcular proporción USD/Bs y mostrar desglose por persona
    const precioTotal = parseFloat(d.precioTotal||0);
    const totalCobrado = usd + bs;
    const porcUSD = (modo==='mixto' && totalCobrado>0) ? usd/totalCobrado : (modo==='usd'?1:0);
    const porcBS  = 1 - porcUSD;
    const _fmtPago = (monto) => {
      if (modo==='mixto') {
        const u=(monto*porcUSD), b=(monto*porcBS);
        return `$${monto.toFixed(2)} ($${u.toFixed(2)} USD + $${b.toFixed(2)} Bs)`;
      }
      if (modo==='bs') return `$${monto.toFixed(2)} (Bs)`;
      return `$${monto.toFixed(2)} USD`;
    };

    const win=window.open("","_blank","width=400,height=500");if(!win)return;
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Recibo AVIPET</title>
      <style>@page{size:80mm auto;margin:4mm;}body{font-family:'Courier New',monospace;font-size:11px;color:#000;margin:0;padding:8px;}
      .center{text-align:center;}.bold{font-weight:bold;}.title{font-size:14px;font-weight:900;}.sep{border-top:1px dashed #000;margin:4px 0;}.big{font-size:18px;font-weight:900;}
      @media print{.no-print{display:none;}}</style></head><body>
      <div class="center"><p class="title">🐾 AVIPET</p><p style="font-size:9px;margin:0;">Centro de Estética Canina</p></div>
      <div class="sep"></div>
      <p><b>Mascota:</b> ${d.paciente||'---'}</p>
      <p><b>Dueño:</b> ${d.duenio||'---'}</p>
      <p><b>Servicio:</b> ${d.servicio==='solo_unas'?'Corte de Uñas':'Baño y Corte'}</p>
      <p><b>Fecha:</b> ${d.fechaSimple||'---'} ${d.hora||''}</p>
      <p><b>Empleado:</b> ${d.empleadoRegistro||'---'}</p>
      <div class="sep"></div>
      <div class="center"><p class="big">$${precioTotal.toFixed(2)}</p></div>
      <p class="center"><b>PAGO:</b> ${pagoStr}</p>
      <div class="sep"></div>
      <p style="font-size:9px;font-weight:bold;">DISTRIBUCIÓN:</p>
      <p style="font-size:9px;">Miguelina: ${_fmtPago(parseFloat(d.pagoPeluquera||0))}${parseFloat(d.adicionalPeluquera||0)>0?' <span style="color:#059669;font-size:8px;">(+$'+parseFloat(d.adicionalPeluquera).toFixed(2)+' bono perro)</span>':''}</p>
      ${parseFloat(d.pagoAyudante1||0)>0?`<p style="font-size:9px;">Adriani: ${_fmtPago(parseFloat(d.pagoAyudante1||0))}</p>`:''}
      ${parseFloat(d.pagoAyudanteExtra||0)>0?`<p style="font-size:9px;">Tridente: ${_fmtPago(parseFloat(d.pagoAyudanteExtra||0))}</p>`:''}
      ${(d.externosPelu&&d.externosPelu.length)?d.externosPelu.map(e=>`<p style="font-size:9px;">${e.nombre} (${e.rol==='peluquero'?'Peluquero':'Ayudante'}): ${_fmtPago(parseFloat(e.pago||0))}</p>`).join(''):''}
      <div class="sep"></div>
      <p class="center" style="font-size:9px;">¡Gracias por visitar AVIPET! 🐾</p>
      <div class="no-print" style="text-align:center;margin-top:10px;"><button onclick="window.print()" style="padding:6px 16px;background:#2563eb;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:900;">Imprimir</button></div>
      </body></html>`);
    win.document.close();win.onload=()=>setTimeout(()=>{win.focus();win.print();},300);
  }catch(e){console.error(e);alert("❌ Error: "+e.message);}
};

// ─── EXTERNOS DINÁMICOS ───────────────────────────────────
window._externosPelu = [];

window.abrirModalExterno = async () => {
  const { value, isConfirmed } = await Swal.fire({
    title: '➕ Agregar externo',
    html:
      '<div style="text-align:left;">' +
      '<label style="font-size:10px;font-weight:900;color:#475569;text-transform:uppercase;display:block;margin-bottom:4px;">Nombre</label>' +
      '<input id="sw_ext_nombre" type="text" style="width:100%;border:2px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-size:13px;font-weight:700;text-transform:uppercase;outline:none;margin-bottom:12px;" placeholder="Nombre del externo">' +
      '<label style="font-size:10px;font-weight:900;color:#475569;text-transform:uppercase;display:block;margin-bottom:6px;">Rol</label>' +
      '<div style="display:flex;gap:8px;">' +
        '<label id="lbl_peluquero" style="flex:1;border:2px solid #bfdbfe;border-radius:10px;padding:10px;text-align:center;cursor:pointer;background:#eff6ff;">' +
          '<input type="radio" name="sw_ext_rol" value="peluquero" checked style="margin-right:4px;">'+
          '<span style="font-size:11px;font-weight:900;color:#1d4ed8;">✂️ Peluquero</span>'+
        '</label>' +
        '<label id="lbl_ayudante" style="flex:1;border:2px solid #d1fae5;border-radius:10px;padding:10px;text-align:center;cursor:pointer;background:#f0fdf4;">' +
          '<input type="radio" name="sw_ext_rol" value="ayudante" style="margin-right:4px;">'+
          '<span style="font-size:11px;font-weight:900;color:#15803d;">🤝 Ayudante</span>'+
        '</label>' +
      '</div>' +
      '</div>',
    showCancelButton: true,
    confirmButtonText: 'Agregar',
    confirmButtonColor: '#7c3aed',
    cancelButtonText: 'Cancelar',
    preConfirm: () => {
      const nombre = document.getElementById('sw_ext_nombre').value.trim().toUpperCase();
      const rol = document.querySelector('input[name="sw_ext_rol"]:checked')?.value || 'peluquero';
      if (!nombre) { Swal.showValidationMessage('Escribe el nombre'); return false; }
      return { nombre, rol };
    }
  });
  if (!isConfirmed || !value) return;
  window._externosPelu.push(value);
  window._renderExternosPelu();
  window.recalcularTotalPelu();
};

window.quitarExterno = (idx) => {
  window._externosPelu.splice(idx, 1);
  window._renderExternosPelu();
  window.recalcularTotalPelu();
};

window._renderExternosPelu = () => {
  const lista = document.getElementById('pExternosList');
  if (!lista) return;
  lista.innerHTML = '';
  (window._externosPelu || []).forEach((e, i) => {
    const rolColor = e.rol === 'peluquero' ? '#1d4ed8' : '#15803d';
    const rolBg    = e.rol === 'peluquero' ? '#eff6ff' : '#f0fdf4';
    const rolLabel = e.rol === 'peluquero' ? '✂️ Peluquero' : '🤝 Ayudante';
    const div = document.createElement('div');
    div.style.cssText = 'display:flex;align-items:center;justify-content:space-between;background:'+rolBg+';border:1.5px solid '+(e.rol==='peluquero'?'#bfdbfe':'#bbf7d0')+';border-radius:10px;padding:6px 10px;';
    div.innerHTML =
      '<span style="font-size:9px;font-weight:900;color:'+rolColor+';text-transform:uppercase;">'+e.nombre+'</span>' +
      '<span style="font-size:8px;color:'+rolColor+';background:white;border-radius:999px;padding:2px 7px;font-weight:700;">'+rolLabel+'</span>' +
      '<button type="button" onclick="window.quitarExterno('+i+')" style="color:#ef4444;font-weight:900;font-size:14px;border:none;background:none;cursor:pointer;line-height:1;">×</button>';
    lista.appendChild(div);
  });
};

// ─── 6. RECALCULAR TOTAL ───
window.recalcularTotalPelu = () => {
  const tipo   = document.getElementById('pTipoServicio')?.value || 'completo';
  const base   = parseFloat(document.getElementById('pTamano')?.value)  || 0;
  const ajuste = parseFloat(document.getElementById('pAjuste')?.value)  || 0;
  const ayu1Act= document.getElementById('pAyudante1')?.checked;
  const ayuExt = document.getElementById('pAyudanteExtra')?.checked;
  const mAyu1  = parseFloat(document.getElementById('pMontoAyu1')?.value) || 0;
  let unas = parseFloat(document.getElementById('pPrecioUnas')?.value);
  if (isNaN(unas) || unas < 0) unas = 0;

  const extPeluqueros = (window._externosPelu||[]).filter(e=>e.rol==='peluquero');
  const extAyudantes  = (window._externosPelu||[]).filter(e=>e.rol==='ayudante');

  const precioBase = tipo === 'solo_unas' ? unas : (base + ajuste);
  const filas = document.querySelectorAll('.mascota-pelu-row');
  let totalCobro = 0, totalPelu = 0, totalA1 = 0, totalAex = 0;
  const totalExtPelu = new Array(extPeluqueros.length).fill(0);
  const totalExtAyu  = new Array(extAyudantes.length).fill(0);

  const chkA1 = document.getElementById('pAyudante1');

  const _calcPorCobro = (cobro) => {
    let pelu = 0, a1 = 0, aex = 0;
    const extP = new Array(extPeluqueros.length).fill(0);
    const extA = new Array(extAyudantes.length).fill(0);
    const _adm = cobro * 0.12, _res = cobro - _adm;

    if (ayuExt) {
      if (chkA1) { chkA1.checked = false; chkA1.disabled = true; }
      // Tridente: Miguelina + Tridente + extPeluqueros + avipet share equally
      const nPelu = 1 + 1 + extPeluqueros.length;
      const share = _res / (nPelu + 1);
      pelu = share; aex = share;
      extPeluqueros.forEach((_,i) => { extP[i] = share; });
    } else {
      if (chkA1) chkA1.disabled = false;
      // Fixed ayudantes ($2/dog if precio >= 10)
      let fixedAyu = 0;
      if (ayu1Act && cobro >= 10) { a1 = 2; fixedAyu += 2; }
      extAyudantes.forEach((_,i) => {
        if (cobro >= 10) { extA[i] = 2; fixedAyu += 2; }
      });
      const pool = _res - fixedAyu;
      // Peluqueros split: Miguelina + extPeluqueros + 1 avipet
      const nPelu = 1 + extPeluqueros.length;
      const share = pool / (nPelu + 1);
      pelu = share;
      extPeluqueros.forEach((_,i) => { extP[i] = share; });
    }
    return { pelu, a1, aex, extP, extA };
  };

  filas.forEach(row => {
    const nombre = row.querySelector('.pelu-nombre')?.value.trim();
    if (!nombre) return;
    const precioInd = parseFloat(row.querySelector('.pelu-precio')?.value) || null;
    const cobro = precioInd !== null ? precioInd : precioBase;
    const r = _calcPorCobro(cobro);
    totalCobro += cobro; totalPelu += r.pelu; totalA1 += r.a1; totalAex += r.aex;
    r.extP.forEach((v,i) => { totalExtPelu[i] += v; });
    r.extA.forEach((v,i) => { totalExtAyu[i]  += v; });
  });

  if (totalCobro === 0) {
    totalCobro = precioBase;
    const r = _calcPorCobro(precioBase);
    totalPelu = r.pelu; totalA1 = r.a1; totalAex = r.aex;
    r.extP.forEach((v,i) => { totalExtPelu[i] = v; });
    r.extA.forEach((v,i) => { totalExtAyu[i]  = v; });
  }

  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = `$ ${v.toFixed(2)}`; };
  setT('pTotalCobro',      totalCobro);
  setT('pResPeluquera',    totalPelu);
  setT('pResAyudante1',    totalA1);
  setT('pResAyudanteExtra',totalAex);

  // Tridente row visibility
  const tridenteRow = document.getElementById('rowResTridente');
  if (tridenteRow) tridenteRow.style.display = ayuExt ? '' : 'none';

  // Externos rows en el resumen
  const rowExt = document.getElementById('rowResExternos');
  if (rowExt) {
    rowExt.innerHTML = '';
    extPeluqueros.forEach((e,i) => {
      rowExt.innerHTML += `<div class="flex justify-between items-center"><span style="font-size:9px;font-weight:700;text-transform:uppercase;color:#1d4ed8;">${e.nombre} ✂️:</span><span style="font-size:12px;font-weight:900;color:#1d4ed8;font-family:monospace;">$ ${(totalExtPelu[i]||0).toFixed(2)}</span></div>`;
    });
    extAyudantes.forEach((e,i) => {
      rowExt.innerHTML += `<div class="flex justify-between items-center"><span style="font-size:9px;font-weight:700;text-transform:uppercase;color:#15803d;">${e.nombre} 🤝:</span><span style="font-size:12px;font-weight:900;color:#15803d;font-family:monospace;">$ ${(totalExtAyu[i]||0).toFixed(2)}</span></div>`;
    });
  }

  const suma = document.getElementById('pResAyudantes');
  if (suma) suma.innerText = `$ ${(totalA1 + totalAex).toFixed(2)}`;
};

// ─── 7. BUSCAR CLIENTE ───
window.buscarClientePeluqueria = async (cedulaInput) => {
  // Normalizar: quitar puntos, comas, guiones, espacios, mayúsculas
  const _norm = (s) => (s||'').replace(/[.,\-\s]/g,'').trim().toUpperCase();
  const valor     = _norm(cedulaInput);
  const valorOrig = (cedulaInput||'').trim();
  if (!valor || valor.length < 4) return;

  // Generar todas las variantes posibles de la cédula
  const variantes = new Set();
  variantes.add(valor);               // 12345678
  variantes.add(valorOrig);           // como se escribió
  variantes.add('V' + valor);         // V12345678
  variantes.add('V-' + valor);        // V-12345678
  variantes.add('v' + valor);         // v12345678
  // Si ya tiene prefijo, agregar sin prefijo
  if (/^[VEJPvejp]/.test(valor)) {
    variantes.add(valor.slice(1));    // quitar la letra inicial
    variantes.add(valor.slice(2));    // quitar letra y guion si hay
  }
  // Quitar duplicados vacíos
  variantes.delete('');

  try {
    let datos = null;
    const varArr = Array.from(variantes).filter(v => v && v.length >= 4);

    // Buscar en consultas, pacientes_peluqueria y fidelidad_peluqueria en paralelo
    const [consultasResults, pelResults, fidResults] = await Promise.all([
      Promise.all(varArr.map(v => getDocs(query(collection(db,'consultas'), where('cedula','==',v), limit(1))).catch(()=>null))),
      Promise.all(varArr.map(v => getDoc(doc(db,'pacientes_peluqueria', v)).catch(()=>null))),
      Promise.all(varArr.map(v => getDoc(doc(db,'fidelidad_peluqueria', v.toLowerCase())).catch(()=>null)))
    ]);

    for (const snap of consultasResults) { if (snap && !snap.empty) { datos = snap.docs[0].data(); break; } }
    if (!datos) { for (const snap of pelResults) { if (snap?.exists()) { datos = snap.data(); break; } } }
    if (!datos) { for (const snap of fidResults) { if (snap?.exists()) { datos = snap.data(); break; } } }

    if (datos) {
      // Llenar campos del dueño
      const llenar = (id, val) => { const el=document.getElementById(id); if(el) el.value=val||""; };
      llenar('pDuenio',    datos.propietario || datos.duenio);
      llenar('pTelefono',  datos.telefono);
      llenar('pTelefono2', datos.telefono2 || '');
      llenar('pDireccion', datos.direccion);

      // Buscar todas las mascotas registradas para esta cédula
      const mascotasSet = new Map(); // nombre → raza

      // Desde consultas veterinarias
      try {
        const snapTodas = await getDocs(query(
          collection(db,"consultas"),
          where("cedula","==",valor)
        ));
        snapTodas.forEach(d => {
          const r = d.data();
          if (r.paciente) mascotasSet.set(r.paciente.toUpperCase(), r.raza || "");
        });
      } catch(e) {}

      // Desde servicios de peluquería — también extraer historial de fotos
      const registrosConFotos = [];
      try {
        const snapPelu = await getDocs(query(
          collection(db,"servicios_estetica"),
          where("cedulaCliente","==",valor)
        ));
        snapPelu.forEach(d => {
          const r = d.data();
          if (r.paciente) mascotasSet.set(r.paciente.toUpperCase(), r.raza || "");
          if (r.fotosLlegada && r.fotosLlegada.length > 0) {
            registrosConFotos.push({
              fecha: r.fechaSimple || '---',
              hora: r.hora || '',
              paciente: r.paciente || '',
              condicion: r.condicion || '',
              fotos: r.fotosLlegada
            });
          }
        });
      } catch(e) {}

      // Mostrar historial de fotos si existen
      const histDiv = document.getElementById('historialFotosPelu');
      const histGrid = document.getElementById('historialFotosGrid');
      if (histDiv && histGrid && registrosConFotos.length > 0) {
        histGrid.innerHTML = '';
        registrosConFotos.forEach(reg => {
          const bloque = document.createElement('div');
          bloque.style.cssText = 'border:1px solid #fde68a;border-radius:10px;padding:8px;background:#fffbeb;margin-bottom:6px;';
          const fotosHtml = reg.fotos.map(f =>
            `<img src="${f}" style="height:60px;width:60px;object-fit:cover;border-radius:8px;border:2px solid #fbbf24;cursor:pointer;"
              onclick="Swal.fire({imageUrl:'${f}',showCloseButton:true,showConfirmButton:false,width:'90vw'})">`
          ).join('');
          bloque.innerHTML = `
            <p style="font-size:9px;font-weight:900;color:#92400e;text-transform:uppercase;margin-bottom:4px;">
              🐾 ${reg.paciente} — ${reg.fecha} ${reg.hora}
            </p>
            ${reg.condicion ? `<p style="font-size:9px;color:#b45309;margin-bottom:4px;font-style:italic;">[!] ${reg.condicion}</p>` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:4px;">${fotosHtml}</div>`;
          histGrid.appendChild(bloque);
        });
        histDiv.classList.remove('hidden');
      } else if (histDiv) {
        histDiv.classList.add('hidden');
      }

      // Desde pacientes_peluqueria
      try {
        const pelSnap = await getDoc(doc(db,"pacientes_peluqueria", valor));
        if (pelSnap.exists()) {
          const r = pelSnap.data();
          if (r.paciente) mascotasSet.set(r.paciente.toUpperCase(), r.raza || "");
        }
      } catch(e) {}

      const mascotas = Array.from(mascotasSet.entries()); // [[nombre, raza], ...]

      if (mascotas.length > 1) {
        // Mostrar selector de mascota
        var htmlSel = '<p style="font-size:11px;color:#64748b;margin-bottom:10px;">Propietario: <b>' + (datos.propietario||datos.duenio||'') + '</b></p>';
        htmlSel += '<div style="display:flex;flex-direction:column;gap:6px;">';
        mascotas.forEach(function(m) {
          htmlSel += '<button class="btn-sel-mascota" data-nombre="' + m[0] + '" data-raza="' + m[1] + '" ' +
            'style="width:100%;padding:10px 14px;border-radius:10px;border:2px solid #bfdbfe;background:#eff6ff;font-weight:900;font-size:12px;color:#1d4ed8;cursor:pointer;text-align:left;display:flex;justify-content:space-between;align-items:center;">' +
            '<span>🐾 ' + m[0] + '</span>' +
            '<span style="font-size:10px;color:#64748b;font-weight:600;">' + m[1] + '</span>' +
            '</button>';
        });
        htmlSel += '<button class="btn-sel-mascota" data-nombre="" data-raza="" ' +
          'style="width:100%;padding:10px 14px;border-radius:10px;border:2px solid #e2e8f0;background:#f8fafc;font-weight:900;font-size:11px;color:#64748b;cursor:pointer;">[E] Nueva mascota</button>';
        htmlSel += '</div>';

        const resSel = await Swal.fire({
          title: '🐾 ¿Cuál mascota viene hoy?',
          html: htmlSel,
          showConfirmButton: false,
          showCancelButton: true,
          cancelButtonText: 'Cancelar',
          didOpen: function() {
            document.querySelectorAll('.btn-sel-mascota').forEach(function(btn) {
              btn.addEventListener('click', function() {
                window._mascotaSelPelu = { nombre: this.dataset.nombre, raza: this.dataset.raza };
                Swal.clickConfirm();
              });
            });
          }
        });

        if (resSel.isDismissed) return;

        const sel = window._mascotaSelPelu || { nombre: '', raza: '' };
        window._mascotaSelPelu = null;

        // Llenar con la mascota seleccionada
        const lista = document.getElementById('listaMascotasPelu');
        const primeraFila = lista?.querySelector('.mascota-pelu-row');
        if (primeraFila && sel.nombre) {
          const inputNombre = primeraFila.querySelector('.pelu-nombre');
          const inputRaza   = primeraFila.querySelector('.pelu-raza');
          if (inputNombre) inputNombre.value = sel.nombre;
          if (inputRaza)   inputRaza.value   = sel.raza;
          llenar('pNombre', sel.nombre);
          llenar('pRaza',   sel.raza);
        } else if (primeraFila && !sel.nombre) {
          // Nueva mascota — limpiar campos
          const inputNombre = primeraFila.querySelector('.pelu-nombre');
          const inputRaza   = primeraFila.querySelector('.pelu-raza');
          if (inputNombre) inputNombre.value = '';
          if (inputRaza)   inputRaza.value   = '';
          llenar('pNombre', '');
          llenar('pRaza',   '');
        }

      } else {
        // Solo una mascota — llenar directamente
        const nombreM = mascotas.length > 0 ? mascotas[0][0] : (datos.paciente || '');
        const razaM   = mascotas.length > 0 ? mascotas[0][1] : (datos.raza     || '');
        const lista = document.getElementById('listaMascotasPelu');
        const primeraFila = lista?.querySelector('.mascota-pelu-row');
        if (primeraFila) {
          const inputNombre = primeraFila.querySelector('.pelu-nombre');
          const inputRaza   = primeraFila.querySelector('.pelu-raza');
          if (inputNombre) inputNombre.value = nombreM;
          if (inputRaza)   inputRaza.value   = razaM;
        }
        llenar('pNombre', nombreM);
        llenar('pRaza',   razaM);
      }
    }

    // Cargar sellos de fidelidad (usando la primera mascota encontrada)
    try {
      const pacNombre = datos?.paciente || "";
      const idFid = `${valor}-${pacNombre}`.toLowerCase().replace(/\s+/g,'');
      const fidSnap = await getDoc(doc(db,"fidelidad_peluqueria", idFid));
      const vis = fidSnap.exists() ? (fidSnap.data().contador || 0) : 0;
      if (typeof window.renderizarSellos === 'function') window.renderizarSellos(vis);
    } catch {
      if (typeof window.renderizarSellos === 'function') window.renderizarSellos(0);
    }

  } catch(e) { console.error("Error búsqueda:", e); }
};

// ─── 8. SELLOS DE FIDELIDAD ───
window.renderizarSellos=(numVisitas)=>{const cont=document.getElementById('contenedorSellos');const contTxt=document.getElementById('contadorVisitas');const badge=document.getElementById('badgeFidelidad');const msg=document.getElementById('proximaGratis');if(!cont||!contTxt)return;let vis=numVisitas%10;if(vis===0&&numVisitas>0)vis=10;contTxt.innerText=`${vis} / 10 VISITAS`;cont.innerHTML='';for(let i=1;i<=10;i++){const activo=i<=vis;const s=document.createElement('div');s.className="h-10 w-10 flex items-center justify-center";s.innerHTML=`<div class="relative w-full h-full flex items-center justify-center"><svg class="w-7 h-7 ${activo?'text-blue-100':'text-slate-200'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 11.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM12 11.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6.5 13.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM17.5 13.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zM12 21.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" stroke-linecap="round"/></svg><svg class="absolute w-7 h-7 fill-blue-600 transition-all duration-700 ${activo?'opacity-100 scale-110':'opacity-0 scale-0'}" viewBox="0 0 24 24"><path d="M12 11.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM12 11.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6.5 13.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM17.5 13.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zM12 21.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg></div>`;cont.appendChild(s);}const esPremio=vis===10;if(badge)badge.classList.toggle('hidden',!esPremio);if(msg)msg.classList.toggle('hidden',!esPremio);};

// ─── 9. TARJETA FIDELIDAD VIP — REDISEÑADA ───
window.descargarTarjetaPelu = async () => {
  const mascota = document.getElementById('pNombre')?.value || "Mascota VIP";
  const cedula  = document.getElementById('pCedula')?.value || "";
  const duenio  = document.getElementById('pDuenio')?.value || "Propietario";
  const tlf     = document.getElementById('pTelefono')?.value.replace(/\D/g,'') || "";

  let visitas = 0, historial = [], ultimaFecha = "";
  try {
    if (cedula && mascota) {
      const idFid   = `${cedula}-${mascota}`.toLowerCase().replace(/\s+/g,'');
      const fidSnap = await getDoc(doc(db,"fidelidad_peluqueria",idFid));
      if (fidSnap.exists()) {
        const fd = fidSnap.data();
        visitas      = fd.contador || 0;
        ultimaFecha  = fd.ultimaFechaSimple || "";
        historial    = Array.isArray(fd.historialVisitas) ? fd.historialVisitas.slice().sort((a,b)=>(a.visita||0)-(b.visita||0)).slice(-10) : [];
      }
    }
  } catch(e){console.warn(e);}

  let vis = visitas % 10; if (vis===0&&visitas>0) vis=10;
  const esPremio = vis === 10;
  const proxima  = esPremio ? "🎁 ¡GRATIS!" : `Visita ${vis+1}/10`;

  // Construir sellos SVG
  const sellosHtml = Array.from({length:10},(_,i)=>{
    const n = i+1;
    const activo = n <= vis;
    return activo
      ? `<div style="width:36px;height:36px;background:linear-gradient(135deg,#ffd700,#ff8c00);border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 8px rgba(255,200,0,0.7);font-size:18px;">🐾</div>`
      : `<div style="width:36px;height:36px;background:rgba(255,255,255,0.08);border-radius:50%;border:2px dashed rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,0.2);font-size:16px;">·</div>`;
  }).join('');

  // Historial compacto
  const histHtml = historial.length === 0
    ? `<p style="opacity:.5;font-style:italic;font-size:9px;">Primera visita en camino...</p>`
    : historial.map(v=>`<div style="display:flex;justify-content:space-between;font-size:9px;margin-bottom:2px;opacity:.8;"><span>#${v.visita||'?'}</span><span>${v.fecha||''}</span></div>`).join('');

  // Crear contenedor DOM temporal para html2canvas
  const wrap = document.createElement('div');
  wrap.style.cssText = "position:fixed;left:-9999px;top:0;z-index:9999;";
  wrap.innerHTML = `
    <div id="tarjetaVIP" style="
      width:680px;height:380px;
      background:linear-gradient(135deg,#0a0a1a 0%,#12174a 40%,#0d1b3e 70%,#0a0a1a 100%);
      border-radius:24px;
      position:relative;overflow:hidden;
      font-family:'Segoe UI',Arial,sans-serif;
      box-shadow:0 30px 80px rgba(0,0,50,.8);
    ">
      <!-- Destellos decorativos -->
      <div style="position:absolute;top:-60px;right:-60px;width:220px;height:220px;background:radial-gradient(circle,rgba(99,102,241,.25) 0%,transparent 70%);border-radius:50%;"></div>
      <div style="position:absolute;bottom:-40px;left:-40px;width:180px;height:180px;background:radial-gradient(circle,rgba(245,158,11,.15) 0%,transparent 70%);border-radius:50%;"></div>
      <div style="position:absolute;top:80px;left:200px;width:120px;height:120px;background:radial-gradient(circle,rgba(139,92,246,.15) 0%,transparent 70%);border-radius:50%;"></div>

      <!-- Línea dorada superior -->
      <div style="position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#ffd700,#ff8c00,#ffd700,transparent);"></div>

      <!-- Contenido principal -->
      <div style="position:relative;z-index:2;padding:28px 32px;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;">

        <!-- CABECERA -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:22px;">🐾</span>
              <div>
                <p style="margin:0;font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:3px;color:#ffd700;">AVIPET</p>
                <p style="margin:0;font-size:8px;color:rgba(255,255,255,.5);letter-spacing:2px;text-transform:uppercase;">Centro de Estética Canina</p>
              </div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="background:linear-gradient(135deg,#ffd700,#ff8c00);border-radius:20px;padding:4px 12px;display:inline-block;">
              <p style="margin:0;font-size:8px;font-weight:900;color:#0a0a1a;text-transform:uppercase;letter-spacing:1px;">⭐ TARJETA VIP</p>
            </div>
            ${esPremio ? `<div style="margin-top:6px;background:linear-gradient(135deg,#7c3aed,#4f46e5);border-radius:20px;padding:4px 12px;display:inline-block;"><p style="margin:0;font-size:8px;font-weight:900;color:#fff;text-transform:uppercase;">🎁 VISITA GRATIS</p></div>` : ''}
          </div>
        </div>

        <!-- NOMBRE MASCOTA -->
        <div>
          <p style="margin:0 0 2px;font-size:8px;color:rgba(255,255,255,.4);text-transform:uppercase;letter-spacing:2px;">Paciente</p>
          <p style="margin:0;font-size:26px;font-weight:900;color:#fff;letter-spacing:-0.5px;text-transform:uppercase;">${mascota}</p>
          <p style="margin:2px 0 0;font-size:10px;color:rgba(255,255,255,.55);">👤 ${duenio} · CI: ${cedula || '---'}</p>
        </div>

        <!-- SELLOS -->
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <p style="margin:0;font-size:9px;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:1.5px;">Progreso de visitas</p>
            <p style="margin:0;font-size:10px;font-weight:900;color:#ffd700;">${vis} / 10</p>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">${sellosHtml}</div>
          <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;">
            <p style="margin:0;font-size:8px;color:rgba(255,255,255,.35);font-style:italic;">Última visita: ${ultimaFecha||'---'}</p>
            <p style="margin:0;font-size:9px;font-weight:900;color:${esPremio?'#ffd700':'rgba(255,255,255,.6)'};">Próxima: ${proxima}</p>
          </div>
        </div>

        <!-- PIE -->
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid rgba(255,255,255,.08);padding-top:10px;">
          <div>
            <p style="margin:0;font-size:7px;color:rgba(255,255,255,.3);text-transform:uppercase;letter-spacing:1px;">Al completar 10 visitas, la siguiente es</p>
            <p style="margin:2px 0 0;font-size:9px;font-weight:900;color:#ffd700;">🎁 COMPLETAMENTE GRATIS</p>
          </div>
          <div style="text-align:right;">
            <p style="margin:0;font-size:7px;color:rgba(255,255,255,.25);font-family:'Courier New',monospace;">${cedula ? 'ID-'+cedula : '🐾 AVIPET'}</p>
          </div>
        </div>

      </div>

      <!-- Línea dorada inferior -->
      <div style="position:absolute;bottom:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#ffd700,#ff8c00,#ffd700,transparent);"></div>
    </div>`;

  document.body.appendChild(wrap);

  Swal.fire({ title:'🎨 Generando tarjeta VIP...', allowOutsideClick:false, didOpen:()=>Swal.showLoading() });

  setTimeout(async () => {
    try {
      const canvas = await html2canvas(wrap.querySelector('#tarjetaVIP'), {
        scale: 3, useCORS: true, backgroundColor: null,
        logging: false
      });
      document.body.removeChild(wrap);
      const img = canvas.toDataURL("image/png");
      const a   = document.createElement("a");
      a.href = img; a.download = `TarjetaVIP_${mascota.replace(/\s+/g,'_')}.png`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      Swal.close();

      if (tlf) {
        const r = await Swal.fire({ icon:'question', title:'¿Enviar por WhatsApp?', showCancelButton:true, confirmButtonText:'Sí', cancelButtonText:'No' });
        if (r.isConfirmed) {
          const msg = encodeURIComponent(`🐾 ¡Hola! Te enviamos la *Tarjeta VIP de Fidelidad* de *${mascota}* en AVIPET.\n\n✅ Cada visita acumula un sello.\n🎁 Al llegar a 10 visitas, ¡la siguiente es COMPLETAMENTE GRATIS!\n\n¡Gracias por confiar en nosotros! 🐾`);
          window.open(`https://wa.me/${tlf}?text=${msg}`,'_blank');
        }
      } else {
        await Swal.fire({ icon:'success', title:'🎨 Tarjeta VIP descargada', timer:2000, showConfirmButton:false });
      }
    } catch (e) {
      try { document.body.removeChild(wrap); } catch {}
      Swal.close();
      Swal.fire('Error', 'No se pudo generar la tarjeta.', 'error');
    }
  }, 700);
};

window.mostrarQRTarjeta=()=>{const cedula=document.getElementById('pCedula')?.value||"";const mascota=document.getElementById('pNombre')?.value||"CLIENTE VIP";const visitas=document.getElementById('contadorVisitas')?.innerText||"0/10";if(!cedula){Swal.fire({icon:'error',title:'FALTA CÉDULA'});return;}Swal.fire({title:`<span class="text-blue-700 font-black italic">TARJETA DIGITAL</span>`,html:`<div class="flex flex-col items-center"><div id="qr_real" class="bg-white p-3 border-4 border-blue-600 rounded-2xl shadow-lg"></div><p class="mt-4 text-sm font-black text-slate-800 uppercase">${mascota}</p><p class="text-[10px] font-bold text-blue-600">CI: ${cedula}</p></div>`,showConfirmButton:true,confirmButtonText:'LISTO',confirmButtonColor:'#1d4ed8',didOpen:()=>{new QRCode(document.getElementById("qr_real"),{text:`AVIPET_VIP\nID:${cedula}\nPET:${mascota}\nVISITS:${visitas}`,width:180,height:180,colorDark:"#1d4ed8",correctLevel:QRCode.CorrectLevel.H});}});};

// ─── 10. LIQUIDACIÓN SEMANAL ───
window.generarCierrePeluqueria=async()=>{const cont=document.getElementById('reportePeluqueriaResultados');if(!cont)return;cont.classList.remove('hidden');cont.innerHTML=`<div class="flex flex-col items-center p-10 bg-white rounded-xl border border-slate-100 mt-4"><div class="animate-spin rounded-full h-10 w-10 border-b-4 border-purple-600 mb-4"></div><p class="text-[10px] font-black uppercase text-purple-900 italic">Calculando...</p></div>`;try{const hace7=new Date();hace7.setDate(hace7.getDate()-7);hace7.setHours(0,0,0,0);const snap=await getDocs(query(collection(db,"servicios_estetica"),where("fecha",">=",hace7),orderBy("fecha","desc")));let totalRec=0,totalPelu=0,totalAyu=0,totalUSD=0,totalBS=0,cnt=0,rows='';snap.forEach(d=>{const r=d.data();const b=parseFloat(r.precioTotal)||0,p=parseFloat(r.pagoPeluquera)||0,a=(parseFloat(r.pagoAyudante1)||0)+(parseFloat(r.pagoAyudanteExtra)||0);totalRec+=b;totalPelu+=p;totalAyu+=a;cnt++;if(r.estatusPago==='pagado'){totalUSD+=parseFloat(r.montoPagadoUSD||0);totalBS+=parseFloat(r.montoPagadoBS||0);}const usd=parseFloat(r.montoPagadoUSD||0),bs=parseFloat(r.montoPagadoBS||0);const pagoStr=r.estatusPago==='pagado'?(usd>0&&bs>0?`$${usd.toFixed(0)}+Bs${bs.toFixed(0)}`:bs>0?`Bs${bs.toFixed(0)}`:`$${usd.toFixed(0)}`):'-';rows+=`<tr class="border-b border-slate-100 hover:bg-purple-50"><td class="p-3 opacity-70">${r.fechaSimple||'---'}</td><td class="p-3 uppercase"><span class="text-purple-600 block">${r.paciente||'---'}</span><span class="text-[8px] text-slate-400">${r.duenio||''}</span></td><td class="p-3 text-center font-mono">$${b.toFixed(2)}</td><td class="p-3 text-center text-blue-700 font-mono font-black">$${p.toFixed(2)}</td><td class="p-3 text-center text-emerald-600 font-mono font-black">$${a.toFixed(2)}</td><td class="p-3 text-center text-[9px] font-bold ${r.estatusPago==='pagado'?'text-emerald-600':'text-red-500'}">${pagoStr}</td></tr>`;});cont.innerHTML=`<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4"><div class="bg-slate-900 border-b-4 border-slate-600 p-4 rounded-xl"><p class="text-[8px] text-slate-400 uppercase font-black mb-1">Bruto 7d</p><p class="text-xl font-black text-white">$${totalRec.toFixed(2)}</p></div><div class="bg-blue-600 border-b-4 border-blue-800 p-4 rounded-xl"><p class="text-[8px] text-blue-100 uppercase font-black mb-1">Peluquera</p><p class="text-xl font-black text-white">$${totalPelu.toFixed(2)}</p></div><div class="bg-emerald-500 border-b-4 border-emerald-700 p-4 rounded-xl"><p class="text-[8px] text-emerald-100 uppercase font-black mb-1">Caja USD</p><p class="text-xl font-black text-white">$${totalUSD.toFixed(2)}</p></div><div class="bg-amber-500 border-b-4 border-amber-700 p-4 rounded-xl"><p class="text-[8px] text-amber-100 uppercase font-black mb-1">Caja Bs</p><p class="text-xl font-black text-white">Bs ${totalBS.toFixed(2)}</p></div></div>${cnt===0?`<div class="mt-6 p-8 text-center bg-white rounded-xl border border-dashed border-slate-300 text-slate-400 font-black uppercase italic text-xs">Sin servicios en 7 días</div>`:`<div class="overflow-x-auto mt-6"><table class="w-full text-left border-collapse rounded-lg overflow-hidden shadow-sm"><thead><tr class="bg-purple-900 text-white uppercase text-[9px] font-black italic"><th class="p-3">Fecha</th><th class="p-3">Mascota</th><th class="p-3 text-center">Total</th><th class="p-3 text-center">Peluquera</th><th class="p-3 text-center">Ayudantes</th><th class="p-3 text-center">Cobrado</th></tr></thead><tbody class="text-[11px] font-bold text-slate-700 bg-white">${rows}</tbody></table></div>`}<button onclick="this.parentElement.classList.add('hidden')" class="w-full mt-4 text-[9px] font-black text-slate-400 uppercase hover:text-red-500 italic">✖ Cerrar</button>`;}catch(e){console.error(e);alert("Error: "+e.message);}};

// ─── 11. EXPORTAR EXCEL ───
window.exportarExcelPeluqueria=async()=>{try{const snap=await getDocs(collection(db,"servicios_estetica"));const datos=[];snap.forEach(d=>{const r=d.data();datos.push({Fecha:r.fechaSimple||'---',Paciente:r.paciente||'---',Dueno:r.duenio||'---',CI:r.cedulaCliente||'---',Telefono:r.telefono||'---',Direccion:r.direccion||'---',Servicio:r.servicio||'---',Total:r.precioTotal||0,Peluquera:r.pagoPeluquera||0,Ayudantes:(parseFloat(r.pagoAyudante1)||0)+(parseFloat(r.pagoAyudanteExtra)||0),PagadoUSD:r.montoPagadoUSD||0,PagadoBS:r.montoPagadoBS||0,TasaCambio:r.tasaCambioPago||0,Estatus:r.estatusPago||'---',Empleado:r.empleadoRegistro||'---'});});if(!datos.length)return alert("No hay datos.");const hoja=XLSX.utils.json_to_sheet(datos);const libro=XLSX.utils.book_new();XLSX.utils.book_append_sheet(libro,hoja,"Peluqueria");XLSX.writeFile(libro,`Peluqueria_${new Date().toISOString().split('T')[0]}.xlsx`);}catch(e){console.error(e);alert("❌ Error: "+e.message);}};

// ─── 12. VALIDAR EMPLEADO ───
window.validarEmpleadoConPin=async(pin)=>{if(!pin)return null;try{const snap=await getDocs(query(collection(db,"empleados"),where("PIN","==",String(pin).trim())));if(snap.empty)return null;const d=snap.docs[0];return{id:d.id,nombre:d.data().nombreEmpleado||d.id};}catch(e){console.error("Error validando empleado:",e);return null;}};

console.log("✅ peluqueria.js v6 -- busqueda cedula sin importar formato");
