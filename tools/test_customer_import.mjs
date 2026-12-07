#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../web/js/app.js", import.meta.url), "utf8");
const start = source.indexOf("function parseDelimitedRows(text) {");
const end = source.indexOf("\nfunction bulkCustomerModal()", start);
assert.ok(start >= 0 && end > start, "customer import parser exists");
const parserSource = source.slice(start, end);
const context = {
  normName: (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase(),
};
vm.createContext(context);
vm.runInContext(`${parserSource}\nglobalThis.parseCsv = parseCustomerCsv; globalThis.parseGrid = parseCustomerRows; globalThis.parseCredits = parseCreditRows; globalThis.parseDelimited = parseDelimitedRows;`, context);

const csvComma = context.parseCsv('Cliente,Teléfono,Correo,Dirección,Límite USD,Notas\n"Ana, Pérez",555,ana@example.com,"Calle 1, casa 2",25.5,"Importado, revisar"');
assert.equal(csvComma.length, 1);
assert.deepEqual({ name: csvComma[0].name, phone: csvComma[0].phone, limit: csvComma[0].creditLimitUsd, notes: csvComma[0].notes }, {
  name: "Ana, Pérez", phone: "555", limit: "25.5", notes: "Importado, revisar",
});

const csvSemicolon = context.parseCsv('Cliente;Teléfono;Límite USD;Notas\r\nLuis;555-0100;125,75;Preferido');
assert.equal(csvSemicolon[0].name, "Luis");
assert.equal(csvSemicolon[0].creditLimitUsd, "125.75");
assert.equal(csvSemicolon[0].notes, "Preferido");

const excelRows = context.parseGrid([
  ["Cliente", "Teléfono", "Correo", "Dirección", "Límite USD", "Notas"],
  ["Marta", 5550101, "marta@example.com", "Vedado", 300.25, "Hoja Excel"],
]);
assert.equal(excelRows.length, 1);
assert.equal(excelRows[0].name, "Marta");
assert.equal(excelRows[0].phone, 5550101);
assert.equal(excelRows[0].creditLimitUsd, "300.25");
assert.equal(excelRows[0].notes, "Hoja Excel");

const creditCsv = context.parseCredits(context.parseDelimited('Cliente;Fecha;Vence;Importe USD;Concepto;Notas\nLuis;2026-12-01;;45,75;Venta anotada;Pendiente'));
assert.equal(creditCsv.length, 1);
assert.equal(creditCsv[0].customerName, "Luis");
assert.equal(creditCsv[0].date, "2026-12-01");
assert.equal(creditCsv[0].totalUsd, "45.75");
assert.equal(creditCsv[0].concept, "Venta anotada");

const excelCredit = context.parseCredits([["Cliente", "Fecha", "Vence", "Importe USD", "Concepto"], ["Marta", 46327, "", 17, "Préstamo"]]);
assert.equal(excelCredit[0].date, "2026-11-01");
assert.equal(excelCredit[0].totalUsd, "17");

console.log("5 escenarios de importación CSV/Excel para clientes y fiados correctos, 0 fallidos");
