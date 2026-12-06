import assert from "node:assert/strict";
import { createCipheriv, createHash } from "node:crypto";
import { webcrypto } from "node:crypto";
import { parseTransfermovilBackup, TransfermovilImportError } from "../web/js/transfermovil.js";

globalThis.crypto ??= webcrypto;

const sha = (name, bytes) => createHash(name.toLowerCase().replace("-", "")).update(bytes).digest();
function aesEcbEncrypt(plain, key) {
  const cipher = createCipheriv("aes-256-ecb", key, null);
  return Buffer.concat([cipher.update(plain), cipher.final()]);
}
function encryptedField(value) {
  const key = sha("SHA-256", Buffer.from("708091521823824654864548452244", "ascii"));
  return aesEcbEncrypt(Buffer.from(value, "utf8"), key).toString("base64");
}
function fixture() {
  const keyPart = "K".repeat(128);
  const data = {
    version_apk: "fixture",
    fecha_exp: "2026-12-06",
    datos: [
      { tabla: "MCBank", dataJSON: JSON.stringify([
        { alias: "Fixture propia", cuenta: encryptedField("1234567890123456"), tipo_moneda: "CUP", agencia: "01", movil_notificar: "5551111" },
      ]) },
      { tabla: "CuentaBanco", dataJSON: JSON.stringify([
        { descripcion: "Proveedor sintético", cuenta: encryptedField("987654321098"), movil: "5552222" },
      ]) },
      { tabla: "RecordSMS", dataJSON: [{ text: "OTP MUST NEVER LEAVE THE PARSER" }] },
      { tabla: "Pin", dataJSON: [{ value: "DO NOT READ" }] },
    ],
  };
  const json = JSON.stringify(data);
  const hash = createHash("sha512").update(json, "utf8").digest("hex");
  const outerKey = createHash("sha256").update(keyPart, "ascii").digest();
  return `${keyPart}${hash}${aesEcbEncrypt(Buffer.from(json, "utf8"), outerKey).toString("base64")}`;
}

const parsed = await parseTransfermovilBackup(fixture());
assert.equal(parsed.schema, "novagest.transfermovil-import.v1");
assert.equal(parsed.own_accounts.length, 1);
assert.equal(parsed.own_accounts[0].account_number, "1234567890123456");
assert.equal(parsed.beneficiaries.length, 1);
assert.equal(parsed.beneficiaries[0].display_name, "Proveedor sintético");
assert.equal(parsed.unreadable, 0);
assert.equal(JSON.stringify(parsed).includes("OTP MUST NEVER LEAVE THE PARSER"), false);
assert.equal(JSON.stringify(parsed).includes("DO NOT READ"), false);

const roundtrip = await parseTransfermovilBackup(JSON.stringify(parsed));
assert.deepEqual(roundtrip.own_accounts, parsed.own_accounts);
assert.deepEqual(roundtrip.beneficiaries, parsed.beneficiaries);

const damaged = fixture().slice(0, -4) + "AAAA";
await assert.rejects(parseTransfermovilBackup(damaged), (err) => err instanceof TransfermovilImportError && ["format", "hash"].includes(err.code));
await assert.rejects(parseTransfermovilBackup("not a backup"), (err) => err instanceof TransfermovilImportError);
await assert.rejects(parseTransfermovilBackup(JSON.stringify({ schema: "novagest.transfermovil-import.v1", own_accounts: [{ account_number: "123" }], beneficiaries: [] })), (err) => err.code === "row");
console.log("OK — Transfermóvil: validación SHA-512, AES-256-ECB, extracción allowlist, secretos/SMS excluidos, JSON de intercambio y daños rechazados");
