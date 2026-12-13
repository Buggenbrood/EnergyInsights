import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { appVersion, newerStable } from "./version";

test("Projektversion stimmt mit Lockdatei, Compose und README überein", () => {
  expect(appVersion).toMatch(/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}(-alpha|-beta)?$/);
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  expect(lock.version).toBe(appVersion);
  expect(lock.packages[""].version).toBe(appVersion);
  expect(readFileSync("docker-compose.yml", "utf8")).toContain(
    "energymonitor:" + appVersion + "}",
  );
  expect(readFileSync("README.md", "utf8").split("\n")[0].split(" ")).toContain(appVersion);
});

test("Stabile Version folgt auf Alpha und Beta derselben Basis", () => {
  expect(newerStable("1.2.0", "1.2.0-alpha")).toBe(true);
  expect(newerStable("1.2.0", "1.2.0-beta")).toBe(true);
  expect(newerStable("1.2.0", "1.2.0")).toBe(false);
  expect(newerStable("1.2.0", "1.10.0-alpha")).toBe(false);
});
