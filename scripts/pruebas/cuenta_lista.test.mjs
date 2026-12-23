import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarCuenta, leerFactor, leerPrecio } from "../../web/src/utilidades/cuentaLista.ts";

test("factor: coma, punto y porcentaje", () => {
  assert.equal(leerFactor("0,6"), 0.6); assert.equal(leerFactor("0.6"), 0.6); assert.equal(leerFactor(".5"), 0.5);
  assert.equal(leerFactor("60%"), 0.6); assert.equal(leerFactor("1,05"), 1.05);
  for (const m of ["", "0", "x0,6", "-1", "1.2.3"]) assert.equal(leerFactor(m), null);
});
test("precio: como venga en la lista", () => {
  for (const p of ["78474", "78.474", "USD 78.474", "U$S 78.474", "u$d 78.474,00", "78,474.00", "78,474", "$ 78.474"]) assert.equal(leerPrecio(p), 78474, p);
  assert.equal(leerPrecio("1.234.567,5"), 1234567.5);
  for (const m of ["", "abc", "1.2.3", "78.47.4", "consultar", "12.34567"]) assert.equal(leerPrecio(m), null, m);
});
test("cuenta y formato", () => {
  const c = (op, numero) => ({ op, numero, nota: "" });
  assert.equal(aplicarCuenta(c("dividir", "0,6"), "100.000"), "USD 166.667");
  assert.equal(aplicarCuenta(c("dividir", "0.5"), "USD 78.474"), "USD 156.948");
  assert.equal(aplicarCuenta(c("multiplicar", "0,5"), "156.948"), "USD 78.474");
  assert.equal(aplicarCuenta(c("multiplicar", "1,05"), "$ 1.000.000"), "$ 1.050.000");
  assert.equal(aplicarCuenta(c("multiplicar", "1,005"), "100"), "USD 101");
  assert.equal(aplicarCuenta(c("ninguna", ""), "100"), null);
});
