/**
 * Pantalla pública de pago QR con verificación criptográfica ECDSA P-256 (anti-phishing).
 * Cumple CSP estricta sin 'unsafe-inline'.
 */
import { applyTheme, normalizeTheme, resolveTheme, systemPrefersDark } from "./theme.js";

function b64urlToBytes(str) {
  const clean = String(str || "").replace(/[^A-Za-z0-9\-_]/g, "");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verificarWebCryptoP256(token, jwk) {
  if (!token || !jwk || !globalThis.crypto?.subtle) return null;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const b64 = token.slice(0, idx);
  const sigB64 = token.slice(idx + 1);
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const input = new TextEncoder().encode(`NOVAGEST-QR-PAY-V2:${b64}`);
    const sig = b64urlToBytes(sigB64);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sig, input);
  } catch {
    return null;
  }
}

function pintarDatos(datos) {
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v || "—";
  };
  set("pTit", datos.titular);
  set("pBan", datos.banco);
  set("pCta", datos.cuenta);
  set("pRef", datos.ref || datos.referencia);
  const conc = document.getElementById("pConcepto");
  if (conc) conc.textContent = datos.concepto ? `Concepto: ${datos.concepto}` : "";
  const montoEl = document.getElementById("pMonto");
  if (montoEl) {
    const n = Number(datos.monto);
    montoEl.textContent = datos.monto && Number.isFinite(n) && n > 0
      ? `${n.toLocaleString("es-CU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${datos.moneda || "USD"}`
      : `Monto libre (${datos.moneda || "USD"})`;
  }
}

function estadoSello(clase, mensaje) {
  const box = document.getElementById("pSello");
  const txt = document.getElementById("pSelloTxt");
  if (box) box.className = `pago-seal ${clase}`;
  if (txt) txt.textContent = mensaje;
}

async function iniciar() {
  const p = new URLSearchParams(location.search);
  const token = p.get("t");

  if (token) {
    try {
      const resp = await fetch(`/api/fin/qr/verificar?t=${encodeURIComponent(token)}`, {
        headers: { Accept: "application/json" },
      });
      const json = await resp.json();
      if (json && json.verificado && json.datos) {
        const localOk = await verificarWebCryptoP256(token, json.publicKeyJwk);
        if (localOk === false) {
          estadoSello("bad", "⚠ Firma ECDSA P-256 rechazada localmente. No realice el pago.");
          return;
        }
        pintarDatos(json.datos);
        estadoSello("ok", "✓ Sello Criptográfico ECDSA P-256 Verificado · Cuenta auténtica");
      } else {
        estadoSello("bad", `⚠ ${json?.motivo || "Enlace de pago alterado o inválido. No realice transferencias."}`);
      }
    } catch {
      // Modo sin conexión: decodifica solo vista informativa advirtiendo que falta verificar con el servidor
      try {
        const b64 = token.split(".")[0];
        const raw = JSON.parse(new TextDecoder().decode(b64urlToBytes(b64)));
        pintarDatos(raw);
        estadoSello("warn", "⚡ Sin conexión al servidor para verificar la firma ECDSA P-256.");
      } catch {
        estadoSello("bad", "⚠ Código QR ilegible o alterado.");
      }
    }
  } else if (p.get("cuenta") || p.get("titular")) {
    // Enlace heredado sin firma criptográfica: se avisa claramente contra suplantación
    pintarDatos({
      titular: p.get("titular"),
      banco: p.get("banco"),
      cuenta: p.get("cuenta"),
      moneda: p.get("moneda"),
      monto: p.get("monto"),
      ref: p.get("ref"),
    });
    estadoSello("warn", "⚠ Enlace sin firma ECDSA P-256: confirme verbalmente el número de cuenta con el comercio.");
  } else {
    estadoSello("warn", "Escanee un código QR emitido desde NovaGest para cargar los datos verificados.");
  }

  const copyBtn = document.getElementById("pCopyCta");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const cta = document.getElementById("pCta")?.textContent || "";
      if (!cta || cta === "—") return;
      try {
        await navigator.clipboard.writeText(cta);
        copyBtn.textContent = "✓ Copiada";
        setTimeout(() => { copyBtn.textContent = "Copiar"; }, 1800);
      } catch {
        copyBtn.textContent = cta;
      }
    });
  }
}

(() => {
  const leerPref = () => {
    try { return normalizeTheme(localStorage.getItem("novagest.theme") || localStorage.getItem("fin-tema") || "system"); }
    catch { return "system"; }
  };
  const pref = leerPref();
  const aplicar = (modo = pref) => applyTheme(document, resolveTheme(modo, systemPrefersDark(window)));
  aplicar(pref);
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const alCambio = () => { if (leerPref() === "system") aplicar(); };
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", alCambio);
  }
})();

iniciar();
