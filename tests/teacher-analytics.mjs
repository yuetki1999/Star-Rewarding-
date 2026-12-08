import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../app/analytics-model.ts", import.meta.url),
  "utf8",
);
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText;
const model = await import(
  "data:text/javascript;base64," + Buffer.from(javascript).toString("base64")
);
let checks = 0;
function check(value, label) {
  assert.ok(value, label);
  checks++;
  console.log("PASS " + label);
}
const filter = {
  from: "",
  to: "",
  classId: "3B",
  studentId: "",
  unit: "",
  mode: "latest",
};
check(
  model.sameAnalysisFilter(filter, {
    mode: "latest",
    unit: "",
    studentId: "",
    classId: "3B",
    to: null,
    from: null,
  }),
  "Applied filter comparison ignores JSON field order and null date representation",
);
check(
  !model.sameAnalysisFilter(filter, { ...filter, classId: "5Blue" }),
  "Unapplied filter changes are detected",
);
check(
  model.exerciseContext(
    { level: "P3", unit: "school-events", format: "listen-choose" },
    "en",
  ) !==
    model.exerciseContext(
      { level: "P3", unit: "ordinal-numbers", format: "listen-choose" },
      "en",
    ),
  "Identical activity titles remain distinguishable by chapter",
);
check(
  model.improvement(null, 100) === null && model.improvement(0, null) === null,
  "No invented progress when either comparison is missing",
);
check(
  model.improvement(0, 60) === 60 &&
    model.improvement(80, 60) === -20 &&
    model.improvement(84.9, 95.3) === 10.4,
  "Progress uses percentage points including zero and decline",
);
for (const format of ["catch", "speak"])
  check(
    !model.isAcademicEvidence({ format }),
    format + " is not used to infer academic strengths",
  );
for (const format of [null, "spell", "listen", "should-verbs"])
  check(
    model.isAcademicEvidence({ format }),
    String(format) + " is academic evidence",
  );
check(
  model.unitLabel("P3:animal-world", "en") === "P3 · Ch.6 Animal World",
  "Bilingual chapter labels retain grade",
);
check(
  model
    .learningAdvice(
      { id: "p5-present-perfect", format: null, unit: null },
      "en",
    )
    .includes("past participle"),
  "Perfect tense advice targets have/has and participles",
);
check(
  model
    .learningAdvice(
      { id: "example", format: "should-verbs", unit: "healthy-grammar" },
      "en",
    )
    .includes("base verb"),
  "Should advice targets the actual verb-form issue",
);
check(
  model
    .learningAdvice({ id: "example", format: "quantifiers", unit: null }, "en")
    .includes("countable"),
  "Quantifier advice targets countability and quantity",
);
check(
  model
    .learningAdvice({ id: "example", format: "sequence", unit: null }, "zh")
    .includes("First"),
  "Sequence advice starts with beginning/end anchors",
);

if (process.env.TEST_CREDENTIALS_FILE) {
  const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const credentials = JSON.parse(
    await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
  );
  async function api(body, token) {
    const r = await fetch(origin + "/api/system", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: r.status, data: await r.json() };
  }
  const sessions = [];
  async function login(id) {
    const c = credentials.find((c) => c.id === id);
    assert.ok(c, "Private credential exists");
    const r = await api({
      action: "login",
      identity: c.id,
      classId: c.class,
      pin: c.pin,
    });
    assert.equal(r.status, 200, "Authorized login succeeds");
    sessions.push(r.data.sessionToken);
    return r.data;
  }
  try {
    check(
      (await api({ action: "study_analytics" })).status === 401,
      "Anonymous analytics denied over HTTP",
    );
    const teacher = await login("teacher-01"),
      student = await login("student-01");
    check(
      (
        await api(
          {
            action: "study_analytics",
            role: "teacher",
            identity: "teacher-01",
          },
          student.sessionToken,
        )
      ).status === 403,
      "Student cannot forge teacher analytics access",
    );
    const token = teacher.sessionToken;
    const r = await api({ action: "study_analytics" }, token);
    assert.equal(r.status, 200);
    check(
      Object.keys(r.data).join(",") === "studyAnalytics",
      "Analytics endpoint returns only the dedicated report envelope",
    );
    const report = r.data.studyAnalytics;
    check(
      report.students.every((s) => s.class !== "7A") &&
        report.summary.students === report.students.length,
      "Default report excludes fictional test class",
    );
    const safe = JSON.stringify(report);
    check(
      ![
        "pin_hash",
        "pin",
        "token",
        "balance",
        "color",
        "avatar",
        "purchase_id",
        "sessionToken",
      ].some((k) => safe.includes('"' + k + '"')),
      "Report excludes credentials, QR secrets, balances and unrelated personal fields",
    );
    const sum = (key) => report.exercises.reduce((n, e) => n + e[key], 0);
    check(
      sum("correct") === report.summary.correct &&
        sum("total") === report.summary.total,
      "Per-exercise weighted numerator and denominator reconcile to summary",
    );
    check(
      report.summary.accuracy ===
        (sum("total")
          ? Math.round((1000 * sum("correct")) / sum("total")) / 10
          : null),
      "Accuracy is sum(correct) divided by sum(questions)",
    );
    check(
      report.students.every((s) => s.total > 0 || s.accuracy === null),
      "Unattempted students are not assigned zero percent",
    );
    const repeated = await api({ action: "study_analytics" }, token);
    check(
      JSON.stringify({ ...repeated.data.studyAnalytics, generatedAt: null }) ===
        JSON.stringify({ ...report, generatedAt: null }),
      "Repeated read produces the same metrics without changing practice history",
    );
    const all = (await api({ action: "study_analytics", mode: "all" }, token))
      .data.studyAnalytics;
    check(
      all.summary.rawAttempts === report.summary.rawAttempts &&
        all.summary.analysedAttempts === all.summary.rawAttempts &&
        all.summary.analysedAttempts >= report.summary.analysedAttempts,
      "All/latest modes account for the same submitted history",
    );
    const cls = (await api({ action: "study_analytics", classId: "3B" }, token))
      .data.studyAnalytics;
    check(
      cls.students.every((s) => s.class === "3B") &&
        cls.exercises.every((e) => e.level === "P3"),
      "P3 class scope has no P5 records",
    );
    const member = cls.students[0];
    const individual = (
      await api(
        { action: "study_analytics", classId: "3B", studentId: member.id },
        token,
      )
    ).data.studyAnalytics;
    check(
      individual.students.length === 1 &&
        individual.students[0].id === member.id &&
        individual.issues.every((i) =>
          i.examples.every((e) => e.studentId === member.id),
        ),
      "Student drill-down isolates metrics and mistake examples",
    );
    const scoped = (
      await api(
        { action: "study_analytics", classId: "3B", unit: "P3:animal-world" },
        token,
      )
    ).data.studyAnalytics;
    check(
      scoped.exercises.every(
        (e) => e.unit === "animal-world" && e.level === "P3",
      ),
      "Chapter scope enforced by server",
    );
    const test = (
      await api({ action: "study_analytics", classId: "7A" }, token)
    ).data.studyAnalytics;
    check(
      test.students.length === 3 &&
        test.students.every((s) => s.class === "7A"),
      "Test class requires explicit selection",
    );
    const empty = (
      await api(
        { action: "study_analytics", from: "2099-01-01", to: "2099-01-02" },
        token,
      )
    ).data.studyAnalytics;
    check(
      empty.summary.rawAttempts === 0 &&
        empty.summary.accuracy === null &&
        empty.issues.length === 0,
      "Empty period gives no evidence rather than false zero accuracy",
    );
    for (const body of [
      { mode: "first" },
      { from: "2026-02-30" },
      { from: "2026-12-08", to: "2026-12-01" },
    ])
      check(
        (await api({ action: "study_analytics", ...body }, token)).status ===
          400,
        "Malformed filter rejected: " + Object.keys(body).join(","),
      );
    const after = await api({ action: "read" }, token);
    check(
      after.status === 200 &&
        JSON.stringify(after.data.students.map((s) => [s.id, s.balance])) ===
          JSON.stringify(teacher.students.map((s) => [s.id, s.balance])),
      "Analytics reads preserve all student point balances",
    );
  } finally {
    for (const token of sessions) await api({ action: "logout" }, token);
  }
}
console.log(`${checks} teacher analytics checks passed`);
