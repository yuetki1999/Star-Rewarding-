// Live integration test: use only a disposable __verb_ fixture, never a real pupil.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const path = process.env.TEST_VERB_CREDENTIALS_FILE;
assert.ok(
  path,
  "Set TEST_VERB_CREDENTIALS_FILE to a disposable fixture credential file",
);
const credentials = JSON.parse(await readFile(path, "utf8"));
assert.ok(
  credentials.id.startsWith("__verb_"),
  "Real student accounts cannot be used for this awarding test",
);
const words = JSON.parse(
  await readFile(new URL("../app/verb-table.json", import.meta.url), "utf8"),
);
const endpoint =
  "https://wdbmlxdqrwopzbykhxsu.supabase.co/functions/v1/spark-system";
let token;
async function api(body, expected = 200) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, expected, data.error ?? "HTTP status");
  return data;
}
try {
  const login = await api({
    action: "login",
    identity: credentials.id,
    pin: credentials.pin,
    classId: "5Blue",
  });
  token = login.sessionToken;
  assert.ok(token);
  const initial = login.selfStudy.verbMatch.weeklyPoints;
  const initialBalance = login.students[0].balance;
  await api(
    {
      action: "verb_start",
      mode: "past",
      level: 5,
      requestId: crypto.randomUUID(),
    },
    400,
  );
  for (let i = 0; i < 6; i++) {
    const mode = i % 2 ? "participle" : "past";
    const level = (i % 4) + 1;
    const body = {
      action: "verb_start",
      mode,
      level,
      requestId: crypto.randomUUID(),
    };
    let result = await api(body);
    let run = result.verbRun;
    assert.equal(run.total, [20, 30, 35, 40][level - 1]);
    assert.equal(
      Date.parse(run.expiresAt) - Date.parse(run.startedAt),
      [90, 70, 60, 40][level - 1] * 1000,
    );
    const replay = await api(body);
    assert.equal(replay.verbRun.startedAt, run.startedAt);
    let lastRequest;
    while (run.status === "active") {
      assert.equal(run.left.length, 5);
      assert.equal(run.right.length, 5);
      assert.ok(!("deck" in run));
      const matches = run.left.map((left) => {
        const expected = words.find((w) => w[0] === left.word)[
          mode === "past" ? 1 : 2
        ];
        return {
          leftId: left.id,
          rightId: run.right.find((right) => right.word === expected).id,
        };
      });
      if (run.round === 0) {
        await api(
          {
            action: "verb_round",
            runId: run.id,
            round: 0,
            matches: [matches[0], matches[0], ...matches.slice(2)],
          },
          400,
        );
      }
      lastRequest = {
        action: "verb_round",
        runId: run.id,
        round: run.round,
        matches,
        elapsedMs: 1,
        points: 40,
      };
      result = await api(lastRequest);
      run = result.verbRun;
    }
    assert.equal(run.status, "completed");
    assert.equal(run.awardedPoints, i < 5 - initial ? 1 : 0);
    const finalReplay = await api(lastRequest);
    assert.equal(finalReplay.verbRun.awardedPoints, run.awardedPoints);
    assert.equal(finalReplay.verbRun.elapsedMs, run.elapsedMs);
    assert.equal(
      result.verbSummary.leaderboard.filter(
        (row) => row.studentId === credentials.id,
      ).length,
      1,
    );
    console.log(
      `PASS live ${mode} level ${level}: ${run.total} pairs, verified completion, replay and weekly cap`,
    );
  }
  const refreshed = await api({ action: "read" });
  assert.equal(refreshed.selfStudy.verbMatch.weeklyPoints, 5);
  assert.equal(refreshed.students[0].balance, initialBalance + 5 - initial);
  assert.equal(refreshed.selfStudy.dailyPoints, login.selfStudy.dailyPoints);
  console.log(
    "PASS balance and ledger reconcile to 5 weekly completion points; ordinary daily study unchanged",
  );
} finally {
  if (token) await api({ action: "logout" });
}
