import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
const dir = mkdtempSync(tmpdir() + "/energy-");
cpSync(".next/standalone", dir, { recursive: true });
cpSync(".next/static", dir + "/.next/static", { recursive: true });
cpSync("migration.sql", dir + "/migration.sql");
const origin = "http://127.0.0.1:3976";
const start = async () => {
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: dir,
    env: { ...process.env, PORT: "3976", HOSTNAME: "127.0.0.1" },
    stdio: "inherit",
  });
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 150));
    if (proc.exitCode !== null) throw Error("Start fehlgeschlagen");
    if (
      await fetch(origin + "/api?health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return proc;
  }
  proc.kill();
  throw Error("Timeout");
};
let proc = await start(),
  browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const p = await browser.newPage({ locale: "de-DE" });
  p.setDefaultTimeout(4500);
  p.on("pageerror", console.error);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const fill = (key, val) => p.locator('[name="' + key + '"]').fill(val);
  const pass = randomUUID();
  await p.goto(origin);
  await fill("name", "Testhaushalt");
  await fill("area", "88");
  await click("Weiter →");
  await fill("password", pass);
  await click("Einrichtung abschließen");
  await p.locator("main .title button").click();
  await fill("name", "Hausstrom");
  await fill("number", "ABC");
  await fill("start", "2024-01-01");
  await fill("initial", "10");
  await click("Speichern");
  await click("Ablesung");
  await p.locator("[name=meter]").selectOption("1");
  await fill("date", "2024-02-01");
  await fill("value", "41");
  await click("Speichern");
  await p.locator("dialog").waitFor({ state: "hidden" });
  const send = (key, data) =>
    p.request.post(origin + "/api", {
      headers: { Origin: origin },
      data: { action: "save", key, data },
    });
  const reading = {
    meter: 1,
    date: "2024-02-01",
    value: "41",
    kind: "Abgelesen",
    note: "",
  };
  expect((await send("readings", reading)).status()).toBe(400);
  expect(
    (
      await send("readings", { ...reading, date: "2024-01-10", value: "99" })
    ).status(),
  ).toBe(400);
  const dates = { start: "2024-01-01", end: "2024-01-31" };
  expect(
    (
      await send("contracts", {
        ...dates,
        name: "Basis",
        provider: "Test",
        number: "1",
        meter: 1,
      })
    ).ok(),
  ).toBeTruthy();
  const tariff = {
    ...dates,
    contract: 1,
    base: "10",
    price: "0.3",
    heat: "1",
    factor: "1",
    tax: "0",
    fees: "0",
    bonus: "0",
    unit: "Monat",
    sewer: "0",
  };
  expect((await send("tariffs", tariff)).ok()).toBeTruthy();
  expect((await send("tariffs", tariff)).status()).toBe(400);
  await p.reload();
  await click("Verträge und Tarife");
  await click("Tarif korrigieren");
  await expect(p.locator("[name=base]")).toHaveValue("10");
  await expect(p.getByLabel("Arbeitspreis (ct/kWh)")).toHaveValue("30");
  await fill("priceCents", "32.5");
  await fill("base", "15.50");
  await fill("end", "2024-02-01");
  await click("Speichern");
  await expect(p.locator("dialog [role=alert]")).toContainText("außerhalb");
  await fill("end", dates.end);
  await click("Speichern");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.getByText("Korrekturen (1)").click();
  await expect(p.locator("details")).toContainText("10 → 15,50");
  await expect(p.locator("details")).toContainText("30 → 32,5");
  await expect(p.locator("main")).toContainText("32,5 ct/kWh");
  const saved = await (await p.request.get(origin + "/api")).json();
  expect(saved.tariffs).toEqual([
    { id: 1, ...tariff, price: "0.325", base: "15.50" },
  ]);
  expect(saved.corrections).toHaveLength(1);
  const body = Buffer.from("%PDF-1.4 test").toString("base64");
  const upload = await p.request.post(origin + "/api", {
    headers: { Origin: origin },
    data: {
      action: "upload",
      data: {
        body,
        name: "Beleg.pdf",
        category: "Test",
        meter: 1,
        contract: null,
        invoice: null,
      },
    },
  });
  expect(upload.ok()).toBeTruthy();
  await click("Abmelden");
  await fill("password", pass);
  await click("Anmelden");
  await p.locator("header").waitFor();
  proc.kill();
  await new Promise((r) => proc.once("exit", r));
  proc = await start();
  await p.reload();
  expect(
    (await (await p.request.get(origin + "/api?document=1")).body()).toString(
      "base64",
    ),
  ).toBe(body);
  await p.getByLabel("Von").fill("2025-09-26");
  await p.getByLabel("Bis").fill("2026-10-13");
  await expect(p.locator(".period-count")).toContainText("383 Tage");
  await p.getByLabel("Von").fill(dates.start);
  await p.getByLabel("Bis").fill(dates.start);
  await expect(p.locator(".period-count")).toContainText("1 Tag");
  await p.getByLabel("Bis").fill(dates.end);
  await expect(p.locator("main")).toContainText("25,58");
  for (const width of [1280, 375]) {
    await p.setViewportSize({ width, height: 900 });
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    await p.screenshot({
      path: dir + "/dashboard" + width + ".png",
      fullPage: true,
    });
  }
  await p.setViewportSize({ width: 1280, height: 900 });
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 200));
  });
  const pdfPage = await browser.newPage();
  await pdfPage.setContent(`<pre style="font-size:10px">Rechnungsnummer QA-7
Strom 01.01.24 - 31.01.24 31 31 kWh 25,58 €
Berechnung Ihres Stromverbrauchs
01.01.24 - 31.01.24 31 14 03 10 41 31 1 31
Berechnung Ihres Arbeitspreises
Tarif 01.01.24 - 31.01.24 31 32,5 10,08
Berechnung Ihres Grundpreises
Tarif 01.01.24 - 31.01.24 31 1 15,50 15,50
Umsatzsteuer 0% 0,00
Strom 20,00 0% 0,00 20,00</pre>`);
  const sample = await pdfPage.pdf();
  await pdfPage.close();
  await click("Abrechnungen");
  await click("Abrechnung erfassen oder PDF einlesen");
  const pdfInput = p.locator("dialog input[type=file]");
  await pdfInput.setInputFiles({
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: sample,
  });
  await expect(p.locator(".notice")).toContainText("1 Position", {
    timeout: 12000,
  });
  await p.getByLabel("Vorschau und Vertragszuordnung geprüft").check();
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("main")).toContainText("Rechnung QA-7");
  await expect(p.locator("main")).toContainText("Maschinell geschätzt");
  await click("Rechnung bearbeiten");
  await p.getByLabel("Gesamtkosten brutto").fill("26");
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("main")).toContainText("Nachzahlung 6,00");
  await click("Abschlagszahlungen");
  await click("Zahlungsplan anlegen");
  await p.locator("dialog select").first().selectOption("1");
  await p.getByLabel("Fällig am").fill("2024-01-31");
  await p.getByLabel("Betrag €").fill("50");
  await p.getByLabel("Anzahl Monate").fill("3");
  await click("Monatlich ergänzen");
  await p.getByLabel("Fällig am").last().fill("2024-03-20");
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  const data = await (await p.request.get(origin + "/api")).json();
  expect(data.payments.map((p) => p.date).sort()).toEqual([
    "2024-01-31",
    "2024-02-29",
    "2024-03-20",
  ]);
  expect(data.positions).toHaveLength(1);
  await click("Verträge und Tarife");
  await click("Vertrag");
  await expect(p.locator("[name=end]")).toHaveValue("");
  await p.locator("[name=meter]").selectOption("1");
  await fill("name", "Flex");
  await fill("provider", "Test");
  await expect(p.getByLabel("Kundennummer (optional)")).toHaveValue("");
  await expect(p.getByLabel("Vertragsnummer (optional)")).toHaveValue("");
  await fill("start", dates.end);
  await expect(p.locator("dialog [role=alert]")).toContainText("Basis");
  await expect(p.getByRole("button", { name: "Speichern" })).toBeDisabled();
  await fill("start", "2024-02-01");
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("main")).toContainText(
    "Flex · ab 01.02.2024 · unbefristet",
  );
  const openContract = {
    meter: 1,
    name: "Doppelt",

    provider: "Andere",
    start: "2024-04-01",
  };
  const conflict = await send("contracts", openContract);
  expect(conflict.status()).toBe(400);
  expect((await conflict.json()).error).toContain("Flex");
  const contracts = (await (await p.request.get(origin + "/api")).json())
    .contracts;
  expect(contracts).toHaveLength(2);
  expect(contracts[0].end).toBeNull();
  expect(
    (
      await send("tariffs", {
        ...tariff,
        contract: contracts[0].id,
        start: "2024-02-01",
        end: "",
      })
    ).ok(),
  ).toBeTruthy();
  await click("Bearbeiten");
  await expect(p.locator("[name=end]")).toHaveValue("");
  await fill("customerNumber", "00123-A");
  await fill("number", "0007-B");
  await fill("end", "2024-03-31");
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  expect((await send("contracts", openContract)).ok()).toBeTruthy();
  await p.reload();
  await click("Verträge und Tarife");
  await expect(p.locator("main")).toContainText(
    "Doppelt · ab 01.04.2024 · unbefristet",
  );
  await expect(p.locator("main")).toContainText("Kundennummer · 00123-A");
  await expect(p.locator("main")).toContainText("Vertragsnummer · 0007-B");
  await expect(p.locator("main")).toContainText("31.03.2024 (Vertragsende)");
  await click("Tarifversion");
  await expect(p.locator("[name=end]")).toHaveValue("");
  await fill("priceCents", "30");
  await click("Speichern");
  await expect(p.locator("dialog")).toHaveCount(0);
  const openTariffs = (await (await p.request.get(origin + "/api")).json())
    .tariffs;
  expect(openTariffs[0].end).toBeNull();
  const duplicate = await send("tariffs", {
    ...tariff,
    contract: openTariffs[0].contract,
    start: "2025-01-01",
    end: "",
  });
  expect(duplicate.status()).toBe(400);
  expect((await duplicate.json()).error).toContain("Überschneidung");
  await click("Tarifversion");
  await expect(p.locator("dialog [role=alert]")).toContainText(
    "Überschneidung",
  );
  await expect(p.getByRole("button", { name: "Speichern" })).toBeDisabled();
  await click("Schließen");
  for (const end of ["2024-06-30", ""]) {
    await click("Tarif korrigieren");
    await fill("end", end);
    await click("Speichern");
    await expect(p.locator("dialog")).toHaveCount(0);
  }
  await expect(p.locator("main")).toContainText("ohne eigenes Enddatum");
  for (const [meter, medium] of [
    [2, "Wasser"],
    [3, "Gas"],
  ]) {
    const response = await send("meters", {
      name: medium,
      medium,
      number: String(meter),
      start: "2024-01-01",
      initial: "0",
      interval: 30,
      role: "Hauptzähler",
      status: "Aktiv",
      limitValue: "0",
      note: "",
    });
    expect(response.ok()).toBeTruthy();
    expect(
      (await send("contracts", { ...openContract, name: medium, meter })).ok(),
    ).toBeTruthy();
  }
  await p.reload();
  await click("Abschlagszahlungen");
  await click("Abschläge planen");
  await p.getByLabel("Erster Monat").fill("2025-01");
  await p.getByLabel("Letzter Monat").fill("2025-03");
  await p.getByLabel("Fälligkeitstag").fill("31");
  for (const [name, value] of [
    ["Strom", "50,20"],
    ["Wasser", "19,80"],
    ["Gas", "100"],
  ])
    await p
      .locator("dialog")
      .getByLabel(new RegExp("^" + name))
      .fill(value);
  await expect(p.locator(".plan-total")).toContainText("170,00");
  await p.getByText("9 Zahlungen · Termine anzeigen").click();
  await expect(p.locator("dialog")).toContainText("28.02.2025");
  await p.setViewportSize({ width: 375, height: 800 });
  expect(
    await p
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await click("Abschläge anlegen");
  await expect(p.locator("dialog")).toHaveCount(0);
  const box = p
    .locator("article")
    .filter({ hasText: "28.02.2025" })
    .locator(".check-line")
    .filter({ hasText: "Wasser" })
    .getByRole("checkbox");
  await box.click();
  await expect(box).toBeChecked();
  const getPayments = async () =>
    (await (await p.request.get(origin + "/api")).json()).payments;
  const after = await getPayments();
  expect(after).toHaveLength(12);
  expect(after.filter((r) => r.status === "Bezahlt")).toMatchObject([
    { date: "2025-02-28", amount: "19.80" },
  ]);
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.reload();
  await click("Abschlagszahlungen");
  await expect(box).toBeChecked();
  await box.click();
  await expect(box).not.toBeChecked();
  expect(
    (await getPayments()).filter((r) => r.status === "Bezahlt"),
  ).toHaveLength(0);
  expect(
    (
      await send("payments", {
        contract: 3,
        date: "2025-02-28",
        amount: "4",
        note: "",
        status: "Erstattung",
      })
    ).ok(),
  ).toBeTruthy();
  await p.reload();
  await click("Abschlagszahlungen");
  const group = p.getByRole("checkbox", { name: "Alle bezahlt am 28.02.2025" });
  await expect(group).not.toBeChecked();
  await box.click();
  await expect(group).toBeChecked({ indeterminate: true });
  const stale = await p.request.post(origin + "/api", {
    headers: { Origin: origin },
    data: {
      action: "paymentDateStatus",
      data: {
        date: "2025-02-28",
        paid: true,
        payments: after
          .filter((r) => r.date === "2025-02-28")
          .map(({ id }) => ({ id, status: "Geplant" })),
      },
    },
  });
  expect(stale.status()).toBe(400);
  expect(
    (await getPayments()).filter((r) => r.status === "Bezahlt"),
  ).toHaveLength(1);
  await p.setViewportSize({ width: 375, height: 800 });
  await group.click();
  await expect(group).toBeChecked();
  await expect(group).toBeEnabled();
  const marked = await getPayments();
  expect(
    marked.filter((r) => r.status === "Bezahlt").map((r) => r.date),
  ).toEqual(Array(3).fill("2025-02-28"));
  expect(marked.filter((r) => r.status === "Erstattung")).toHaveLength(1);
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.reload();
  await click("Abschlagszahlungen");
  await expect(group).toBeChecked();
  await group.press("Space");
  await expect(group).not.toBeChecked();
  await expect(group).toBeEnabled();
  const cleared = await getPayments();
  expect(cleared.filter((r) => r.status === "Bezahlt")).toHaveLength(0);
  expect(cleared.filter((r) => r.status === "Erstattung")).toHaveLength(1);
  expect(
    (
      await send("meters", {
        name: "Garten",
        medium: "Wasser",
        number: "G4",
        start: "2024-01-01",
        initial: "0",
        interval: 30,
        role: "Unterzähler",
        status: "Aktiv",
        limitValue: "0",
        note: "",
      })
    ).ok(),
  ).toBeTruthy();
  for (const [meter, date, value] of [
    [2, "2024-01-15", "10"],
    [2, "2024-02-01", "21.5"],
    [2, "2024-02-15", "25"],
    [2, "2024-02-16", "30"],
    [3, "2024-02-01", "1234.125"],
    [4, "2024-02-04", "5"],
  ]) {
    expect(
      (
        await send("readings", {
          ...reading,
          meter,
          date,
          value,
          kind: meter === 3 ? "Geschätzt" : "Abgelesen",
        })
      ).ok(),
    ).toBeTruthy();
  }
  await p.reload();
  await click("Strom");
  await p.getByLabel("Von").fill("2024-02-01");
  await p.getByLabel("Bis").fill("2024-02-01");
  const rows = p.locator(".reading-table tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("41 kWh");
  await click("Gas");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("1.234,125 m³");
  await expect(rows).toContainText("Geschätzt");
  await click("Wasser");
  await p.getByLabel("Bis").fill("2024-02-15");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("Unterzähler");
  await p.getByLabel("Zähler", { exact: true }).selectOption("2");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("15.02.2024");
  await expect(rows.last()).toContainText("11,5 m³");
  await expect(rows.last()).toContainText("seit 15.01.2024 · 17 Tage");
  await p.setViewportSize({ width: 375, height: 800 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await p.getByLabel("Von").fill("2024-02-02");
  await p.getByLabel("Bis").fill("2024-02-14");
  await expect(p.locator("main")).toContainText(
    "Für diese Auswahl liegen keine Ablesungen vor.",
  );
  await p.setViewportSize({ width: 1280, height: 800 });
  const other = await browser.newContext();
  const auth = (action, password, data = {}) =>
    other.request.post(origin + "/api", {
      headers: { Origin: origin },
      data: { action, password, data },
    });
  const changed = randomUUID();
  expect(
    (await auth("changePassword", pass, { newPassword: changed })).status(),
  ).toBe(400);
  expect((await auth("login", pass)).ok()).toBeTruthy();
  expect(
    (await auth("changePassword", pass, { newPassword: "kurz" })).status(),
  ).toBe(400);
  await click("Einstellungen");
  await click("Passwort ändern");
  await fill("password", randomUUID());
  await fill("newPassword", changed);
  await fill("repeatPassword", randomUUID());
  await click("Passwort speichern");
  await expect(p.locator("dialog [role=alert]")).toContainText(
    "stimmen nicht überein",
  );
  await fill("repeatPassword", changed);
  await click("Passwort speichern");
  await expect(p.locator("dialog [role=alert]")).toContainText(
    "bisherige Passwort",
  );
  await fill("password", pass);
  await click("Passwort speichern");
  await expect(p.getByText("Willkommen zurück")).toBeVisible();
  expect(await (await other.request.get(origin + "/api")).json()).toEqual({
    login: true,
  });
  expect((await auth("login", pass)).status()).toBe(400);
  await fill("password", changed);
  await click("Anmelden");
  await p.locator("header").waitFor();
  expect(await getPayments()).toHaveLength(13);
  await other.close();
  console.log("OK", dir);
} finally {
  await browser?.close();
  proc.kill();
}
