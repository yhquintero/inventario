const MAX_BYTES = 5 * 1024 * 1024;
const FIELD_KEY = "708091521823824654864548452244";
const SCHEMA = "novagest.transfermovil-import.v1";
const encoder = new TextEncoder();

export class TransfermovilImportError extends Error {
  constructor(code) { super(code); this.name = "TransfermovilImportError"; this.code = code; }
}

function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function decodeBase64(value) {
  if (typeof value !== "string" || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 === 1) {
    throw new TransfermovilImportError("format");
  }
  const padded = value + "=".repeat((4 - value.length % 4) % 4);
  let binary;
  try { binary = atob(padded); } catch { throw new TransfermovilImportError("format"); }
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function sha(name, bytes) {
  return new Uint8Array(await crypto.subtle.digest(name, bytes));
}

// The Web Crypto API omits AES-ECB. Use CBC with a zero IV and recover D(C_i)
// by XORing each plaintext block with the preceding ciphertext block.
async function aesEcbDecrypt(keyBytes, ciphertext) {
  if (!ciphertext.length || ciphertext.length % 16) throw new TransfermovilImportError("format");
  let key;
  try { key = await crypto.subtle.importKey("raw", keyBytes, "AES-CBC", false, ["encrypt", "decrypt"]); }
  catch { throw new TransfermovilImportError("crypto"); }
  const last = ciphertext.slice(ciphertext.length - 16);
  const syntheticPad = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: last }, key, new Uint8Array()));
  const joined = new Uint8Array(ciphertext.length + syntheticPad.length);
  joined.set(ciphertext);
  joined.set(syntheticPad, ciphertext.length);
  let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, key, joined)); }
  catch { throw new TransfermovilImportError("format"); }
  for (let i = 16; i < ciphertext.length; i++) plain[i] ^= ciphertext[i - 16];
  const pad = plain.at(-1);
  if (!pad || pad > 16 || plain.slice(-pad).some((b) => b !== pad)) throw new TransfermovilImportError("format");
  return plain.slice(0, -pad);
}

function asText(v, max = 160) {
  if (typeof v !== "string" && !(typeof v === "number" && Number.isFinite(v))) return "";
  return String(v).trim().slice(0, max);
}

function validAccount(v, own = false) {
  return typeof v === "string" && /^\d{8,20}$/.test(v) && (!own || v.length === 16);
}

function normalizedJson(doc) {
  if (!doc || doc.schema !== SCHEMA || !Array.isArray(doc.own_accounts) || !Array.isArray(doc.beneficiaries)) {
    throw new TransfermovilImportError("format");
  }
  if (doc.own_accounts.length > 500 || doc.beneficiaries.length > 500) throw new TransfermovilImportError("limit");
  const own = doc.own_accounts.map((r) => {
    if (!r || !validAccount(r.account_number, true)) throw new TransfermovilImportError("row");
    return {
      type: "own_card", alias: asText(r.alias), account_number: r.account_number,
      currency: asText(r.currency, 8).toUpperCase(), branch: asText(r.branch, 40),
      notification_mobile: asText(r.notification_mobile, 32),
    };
  });
  const beneficiaries = doc.beneficiaries.map((r) => {
    if (!r || !validAccount(r.account_number)) throw new TransfermovilImportError("row");
    return {
      type: "beneficiary", display_name: asText(r.display_name),
      account_number: r.account_number, mobile: asText(r.mobile, 32),
    };
  });
  return {
    schema: SCHEMA,
    source: asText(doc.source, 120) || "Transfermóvil local backup",
    source_app_version: asText(doc.source_app_version, 32),
    source_exported_at: asText(doc.source_exported_at, 80),
    own_accounts: own,
    beneficiaries,
    unreadable: Number.isInteger(doc.unreadable) ? Math.max(0, Math.min(1000, doc.unreadable)) : 0,
  };
}

function tableRows(doc, tableName) {
  const table = doc.datos.find((item) => item && item.tabla === tableName);
  if (!table) return [];
  let rows = table.dataJSON;
  if (typeof rows === "string") {
    try { rows = JSON.parse(rows); } catch { throw new TransfermovilImportError("format"); }
  }
  if (!Array.isArray(rows) || rows.length > 500) throw new TransfermovilImportError("limit");
  return rows.filter((r) => r && typeof r === "object" && !Array.isArray(r));
}

/** Parse only own cards and saved beneficiaries; never reads SMS/secrets tables. */
export async function parseTransfermovilBackup(text) {
  if (typeof text !== "string" || encoder.encode(text).byteLength > MAX_BYTES) throw new TransfermovilImportError("limit");
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  // NovaGest interchange JSON can be imported again without decrypting the source backup.
  if (trimmed.startsWith("{")) {
    try { return normalizedJson(JSON.parse(trimmed)); }
    catch (e) { if (e instanceof TransfermovilImportError) throw e; throw new TransfermovilImportError("format"); }
  }
  const content = trimmed.replace(/\s+/g, "");
  const keyPart = content.slice(0, 128);
  const expectedHash = content.slice(128, 256);
  if (content.length <= 256 || !/^[\x21-\x7e]{128}$/.test(keyPart) || !/^[0-9a-f]{128}$/.test(expectedHash)) {
    throw new TransfermovilImportError("format");
  }
  const encrypted = decodeBase64(content.slice(256));
  const outerKey = await sha("SHA-256", encoder.encode(keyPart));
  const clearBytes = await aesEcbDecrypt(outerKey, encrypted);
  let jsonText;
  try { jsonText = new TextDecoder("utf-8", { fatal: true }).decode(clearBytes); }
  catch { throw new TransfermovilImportError("format"); }
  if (hex(await sha("SHA-512", encoder.encode(jsonText))) !== expectedHash) throw new TransfermovilImportError("hash");
  let doc;
  try { doc = JSON.parse(jsonText); } catch { throw new TransfermovilImportError("format"); }
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.datos)) throw new TransfermovilImportError("format");

  const fieldKey = await sha("SHA-256", encoder.encode(FIELD_KEY));
  async function decryptNumber(encoded, own = false) {
    const decoded = await aesEcbDecrypt(fieldKey, decodeBase64(String(encoded ?? "")));
    let value;
    try { value = new TextDecoder("utf-8", { fatal: true }).decode(decoded); }
    catch { throw new TransfermovilImportError("row"); }
    if (!validAccount(value, own)) throw new TransfermovilImportError("row");
    return value;
  }

  const own = [];
  let unreadable = 0;
  for (const row of tableRows(doc, "MCBank")) {
    try {
      own.push({ type: "own_card", alias: asText(row.alias), account_number: await decryptNumber(row.cuenta, true),
        currency: asText(row.tipo_moneda, 8).toUpperCase(), branch: asText(row.agencia, 40),
        notification_mobile: asText(row.movil_notificar, 32) });
    } catch (e) { if (e instanceof TransfermovilImportError && e.code === "limit") throw e; unreadable++; }
  }
  for (const row of tableRows(doc, "TarjetaPropia")) {
    const pan = asText(row.serie, 32).replace(/[-\s]/g, "");
    if (validAccount(pan, true)) own.push({ type: "own_card", alias: asText(row.descripcion), account_number: pan,
      currency: asText(row.tipo_moneda, 8).toUpperCase(), branch: "", notification_mobile: "" });
    else unreadable++;
  }

  const beneficiaries = [];
  for (const row of tableRows(doc, "CuentaBanco")) {
    try {
      beneficiaries.push({ type: "beneficiary", display_name: asText(row.descripcion),
        account_number: await decryptNumber(row.cuenta), mobile: asText(row.movil, 32) });
    } catch (e) { if (e instanceof TransfermovilImportError && e.code === "limit") throw e; unreadable++; }
  }
  const clean = normalizedJson({ schema: SCHEMA, source: "Transfermóvil local backup; SHA-512 verified",
    source_app_version: doc.version_apk, source_exported_at: doc.fecha_exp, own_accounts: own, beneficiaries, unreadable });
  if (!clean.own_accounts.length && !clean.beneficiaries.length) throw new TransfermovilImportError("empty");
  return clean;
}

export async function parseTransfermovilFile(file) {
  if (!file || file.size > MAX_BYTES) throw new TransfermovilImportError("limit");
  try { return await parseTransfermovilBackup(await file.text()); }
  catch (e) { if (e instanceof TransfermovilImportError) throw e; throw new TransfermovilImportError("format"); }
}

export function transfermovilErrorMessage(error) {
  return ({
    limit: "El archivo supera 5 MB o contiene demasiados registros.",
    format: "No se reconoce el respaldo o el JSON de NovaGest.",
    hash: "La huella SHA-512 del respaldo no coincide; no se importó nada.",
    row: "Algunas filas no se pudieron leer y se omitieron.",
    empty: "No hay cuentas propias ni beneficiarios reconocibles en el respaldo.",
    crypto: "El navegador no dispone de las operaciones criptográficas requeridas.",
  })[error?.code] || "No se pudo procesar el respaldo de forma segura.";
}
