import { newerStable } from "../../lib/version";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import {
  matchesPassword,
  passwordHash,
  replacePassword,
  validPassword,
} from "../../lib/password";
import { z } from "zod";
import {
  open,
  snapshot,
  save,
  saveBatch,
  setPaymentDateStatus,
  togglePayment,
  Invalid,
  household,
} from "../../lib/db";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function authorized(req: NextRequest) {
  return open()
    .prepare("SELECT 1 FROM sessions WHERE token=? AND expires>?")
    .get(digest(req.cookies.get("session")?.value || ""), Date.now());
}
export async function GET(req: NextRequest) {
  const db = open();
  if (req.nextUrl.searchParams.has("health"))
    return json({ ok: !!db.prepare("SELECT 1").get() });
  if (req.nextUrl.searchParams.has("release") && authorized(req)) {
    const repo = process.env.REPOSITORY || "Buggenbrood/EnergyInsights";
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo))
      return json({ message: "Repository ungültig" });
    try {
      const result = await fetch(
        "https://api.github.com/repos/" + repo + "/releases/latest",
        {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        },
      );
      if (result.status === 404)
        return json({
          message: "Kein öffentliches stabiles Release gefunden.",
        });
      if (!result.ok) throw Error();
      const rel = await result.json();
      const version = z
        .string()
        .regex(/^v?\d+\.\d+\.\d+$/)
        .parse(rel.tag_name)
        .replace(/^v/, "");
      return json({
        message:
          (newerStable(version) ? "Update verfügbar" : "Letztes Release") +
          " · " +
          version +
          " · " +
          rel.published_at +
          " · " +
          String(rel.body ?? "").slice(0, 2000),
      });
    } catch {
      return json({ message: "GitHub-Prüfung fehlgeschlagen." });
    }
  }
  const doc = req.nextUrl.searchParams.get("document");
  if (doc && authorized(req)) {
    const file = db
      .prepare("SELECT name,body FROM documents WHERE id=?")
      .get(doc);
    if (!file) return json({}, 404);
    return new NextResponse(new Uint8Array(file.body as Uint8Array), {
      headers: {
        "Content-Disposition":
          "attachment; filename*=UTF-8''" +
          encodeURIComponent(String(file.name)),
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  }
  const home = db.prepare("SELECT name,people,area,budget FROM home").get();
  return json(
    !home
      ? { setup: true }
      : authorized(req)
        ? {
            home,
            ...snapshot(),
            documents: db
              .prepare(
                "SELECT id,name,category,meter,contract,invoice,stamp FROM documents ORDER BY id DESC",
              )
              .all(),
          }
        : { login: true },
  );
}
let attempts: number[] = [];
export async function POST(req: NextRequest) {
  const secure = process.env.HTTPS_ONLY === "1";
  if (
    !req.headers.get("origin") ||
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN ||
        "http" + (secure ? "s" : "") + "://" + req.headers.get("host")) ||
    req.headers.get("content-type") !== "application/json"
  )
    return json({ error: "Ungültiger Ursprung" }, 403);
  const db = open();
  try {
    if (Number(req.headers.get("content-length")) > 7600000)
      return json({ error: "Datei zu groß" }, 413);
    const { action, key, data, row, password } = await req.json();
    db.exec("BEGIN IMMEDIATE");
    let token = "";
    if (
      action === "setup" ||
      action === "login" ||
      action === "changePassword"
    ) {
      const changing = action === "changePassword";
      if (changing && !authorized(req))
        throw new Invalid("Sitzung abgelaufen. Bitte neu laden.");
      attempts = attempts.filter((t) => Date.now() - t < 60000);
      if (attempts.length >= 6) throw new Invalid("Bitte eine Minute warten");
      attempts.push(Date.now());
      if (!validPassword(password))
        throw new Invalid("Das Passwort muss 12 bis 256 Zeichen lang sein.");
      const home = db.prepare("SELECT hash FROM home").get();
      if (!home && action === "setup") {
        const hash = passwordHash(password);
        const h = household.parse(data);
        db.prepare("INSERT INTO home VALUES(1,?,?,?,?,?)").run(
          h.name,
          h.people,
          h.area,
          h.budget,
          hash,
        );
      } else if (
        !home ||
        action === "setup" ||
        !matchesPassword(password, home.hash)
      )
        throw new Invalid(
          changing
            ? "Das bisherige Passwort stimmt nicht."
            : "Anmeldung fehlgeschlagen",
        );
      attempts = [];
      if (changing) {
        if (!validPassword(data?.newPassword))
          throw new Invalid(
            "Das neue Passwort muss 12 bis 256 Zeichen lang sein.",
          );
        if (data.newPassword === password)
          throw new Invalid("Bitte ein anderes Passwort wählen.");
        replacePassword(db, data.newPassword);
      } else {
        token = randomBytes(32).toString("hex");
        db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
        db.prepare("INSERT INTO sessions VALUES(?,?)").run(
          digest(token),
          Date.now() + 43200000,
        );
      }
    } else {
      if (!authorized(req))
        throw new Invalid("Sitzung abgelaufen. Bitte neu laden.");
      if (action === "upload") {
        const link = z.coerce.number().int().positive().nullable();
        const d = z
          .object({
            name: z
              .string()
              .regex(/^[\p{L}\p{N} _().-]{1,140}\.(pdf|jpg|jpeg|png)$/iu),
            category: z.string().trim().min(1).max(80),
            body: z.string().max(7100000),
            meter: link,
            contract: link,
            invoice: link,
          })
          .parse(data);
        const body = Buffer.from(d.body, "base64");
        const prefix = d.name.match(/pdf$/i)
          ? "255044462d"
          : d.name.match(/png$/i)
            ? "89504e470d0a1a0a"
            : "ffd8ff";
        if (
          body.length > 5242880 ||
          !body.subarray(0, 8).toString("hex").startsWith(prefix)
        )
          throw new Invalid("Dateityp oder Größe ungültig");
        db.prepare(
          "INSERT INTO documents(name,category,meter,contract,invoice,body) VALUES(?,?,?,?,?,?)",
        ).run(d.name, d.category, d.meter, d.contract, d.invoice, body);
      } else if (action === "removeFile")
        db.prepare("DELETE FROM documents WHERE id=?").run(
          z.coerce.number().int().positive().parse(row),
        );
      else if (action === "logout") db.prepare("DELETE FROM sessions").run();
      else if (action === "home") {
        const h = household.parse(data);
        db.prepare("UPDATE home SET name=?,people=?,area=?,budget=?").run(
          h.name,
          h.people,
          h.area,
          h.budget,
        );
      } else if (action === "paymentStatus") togglePayment(row, data);
      else if (action === "paymentDateStatus") setPaymentDateStatus(data);
      else if (
        action === "bill" ||
        action === "schedule" ||
        action === "monthly"
      )
        saveBatch(data, action !== "bill", action === "monthly");
      else if (action === "save" || action === "delete")
        save(key, data, row, action === "delete");
      else if (action === "import") {
        for (const item of z.array(z.unknown()).min(1).max(500).parse(data))
          save("readings", item, null, false);
      } else throw new Invalid("Aktion unbekannt");
    }
    db.exec("COMMIT");
    const res = json({ ok: true });
    if (token || action === "logout" || action === "changePassword")
      res.cookies.set("session", token, {
        httpOnly: true,
        sameSite: "strict",
        secure,
        path: "/",
        maxAge: token ? 43200 : 0,
      });
    return res;
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    return json(
      {
        error:
          e instanceof Invalid
            ? e.message
            : String(e).includes("UNIQUE")
              ? "Nummer oder Ablesetag bereits vorhanden."
              : String(e).includes("FOREIGN KEY")
                ? "Verknüpfte Daten prüfen."
                : "Eingaben prüfen. Zahlen mit höchstens acht Nachkommastellen.",
      },
      400,
    );
  }
}
