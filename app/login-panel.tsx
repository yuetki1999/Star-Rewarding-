import { useEffect, useState } from "react";
import {
  GraduationCap,
  LockKeyhole,
  QrCode,
  Users,
  LoaderCircle,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import SchoolAvatar, { type AvatarProfile } from "./school-avatar";

type StudentOption = AvatarProfile & {
  id: string;
  zh: string;
  en: string;
  class: string;
  no: string;
};
type Props = {
  lang: "zh" | "en";
  busy: boolean;
  qrToken: string;
  onClearQr: () => void;
  onLogin: (body: Record<string, unknown>) => Promise<boolean>;
};
export default function LoginPanel({
  lang,
  busy,
  qrToken,
  onClearQr,
  onLogin,
}: Props) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [mode, setMode] = useState<"student" | "teacher">("student");
  const [classId, setClassId] = useState(""),
    [identity, setIdentity] = useState(""),
    [pin, setPin] = useState("");
  const [classes, setClasses] = useState<string[]>([]),
    [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const [rememberMe, setRememberMe] = useState(false);
  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    setStudents([]);
    setIdentity("");
    setPin("");
    void (async () => {
      try {
        const response = await apiFetch({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login_options", classId, qrToken }),
        });
        const data = (await response.json()) as {
          classes?: string[];
          students?: StudentOption[];
          error?: string;
        };
        if (ignore) return;
        if (!response.ok) {
          setError(data.error === "INVALID_QR" ? "qr" : "network");
          return;
        }
        setClasses(data.classes ?? []);
        setStudents(data.students ?? []);
        if (qrToken && data.students?.[0]) {
          setIdentity(data.students[0].id);
        }
      } catch {
        if (!ignore) setError("network");
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [classId, qrToken, retry]);
  const qrStudent = qrToken ? students[0] : undefined;
  useEffect(() => {
    if (!qrToken) return;
    let stopped = false;
    const update = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await apiFetch({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login_options", qrToken }),
        });
        const d = (await r.json()) as { students?: StudentOption[] };
        if (!stopped && r.ok && d.students?.[0]) {
          const next = d.students[0];
          setStudents((old) =>
            (old[0]?.avatar_version ?? 0) > (next.avatar_version ?? 0)
              ? old
              : [next],
          );
        }
      } catch {
        /* A later refresh will retry. */
      }
    };
    const timer = setInterval(() => void update(), 10000);
    window.addEventListener("focus", update);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [qrToken]);
  const canSubmit =
    !busy &&
    !loading &&
    !error &&
    (mode === "teacher" || Boolean(identity)) &&
    new RegExp(`^[0-9]{${mode === "teacher" ? 8 : 6}}$`).test(pin);
  return (
    <section className="login-panel pin-login">
      <div className="login-tabs" aria-label={t("登入身份", "Login role")}>
        <button
          className={mode === "student" ? "active" : ""}
          aria-pressed={mode === "student"}
          disabled={busy}
          onClick={() => {
            setMode("student");
            setPin("");
          }}
        >
          <Users size={18} />
          {t("學生登入", "Student login")}
        </button>
        <button
          className={mode === "teacher" ? "active" : ""}
          aria-pressed={mode === "teacher"}
          disabled={busy}
          onClick={() => {
            setMode("teacher");
            setPin("");
          }}
        >
          <GraduationCap size={18} />
          {t("老師登入", "Teacher login")}
        </button>
      </div>
      <div className="section-heading">
        <div>
          <h2>
            {mode === "teacher"
              ? t("劉悅琪老師，歡迎回來", "Welcome back, 劉悅琪老師")
              : qrToken
                ? t("已識別學生 QR code", "Student QR code recognised")
                : t("開始你的成長旅程", "Start your growth journey")}
          </h2>
          <p>
            {mode === "teacher"
              ? t("輸入老師專用的 8 位 PIN", "Enter your 8-digit teacher PIN")
              : qrToken
                ? t(
                    "輸入個人 PIN 即可登入",
                    "Enter your personal PIN to sign in",
                  )
                : t(
                    "選班別／組別 → 選姓名 → 輸入 PIN",
                    "Choose class / group → Choose name → Enter PIN",
                  )}
          </p>
        </div>
        <LockKeyhole size={26} />
      </div>
      {error && (
        <div className="form-error" role="alert">
          {error === "qr"
            ? t(
                "無效的學生 QR code，請重新掃描或改用班別登入。",
                "Invalid student QR code. Scan again or sign in by class.",
              )
            : t(
                "未能載入登入資料，請檢查網絡。",
                "Unable to load sign-in options. Check your connection.",
              )}
          {error === "network" && (
            <button
              className="text-button"
              onClick={() => setRetry((v) => v + 1)}
            >
              {t("重試", "Retry")}
            </button>
          )}
        </div>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!canSubmit) return;
          const ok = await onLogin({
            action: "login",
            identity: mode === "teacher" ? "teacher-01" : identity,
            pin,
            ...(mode === "teacher" ? { rememberMe } : {}),
            ...(mode === "student"
              ? qrToken
                ? { qrToken }
                : { classId }
              : {}),
          });
          if (ok) setPin("");
        }}
      >
        {mode === "student" &&
          (qrToken ? (
            qrStudent && (
              <div className="qr-login-student">
                <SchoolAvatar
                  profile={qrStudent}
                  label={
                    (lang === "zh" ? qrStudent.zh : qrStudent.en) + " avatar"
                  }
                />
                <div>
                  <strong>{lang === "zh" ? qrStudent.zh : qrStudent.en}</strong>
                  <span>
                    {qrStudent.class} · {qrStudent.no}
                  </span>
                  <small>{t("最新 Avatar", "Latest avatar")}</small>
                </div>
              </div>
            )
          ) : (
            <div className="login-select-grid">
              <div>
                <label htmlFor="login-class">
                  1. {t("班別／組別", "Class / group")}
                </label>
                <select
                  id="login-class"
                  value={classId}
                  disabled={busy}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setIdentity("");
                    setPin("");
                  }}
                >
                  <option value="">
                    {t("請選擇班別／組別", "Choose a class / group")}
                  </option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="login-student">
                  2. {t("學生姓名", "Student name")}
                </label>
                <select
                  id="login-student"
                  value={identity}
                  disabled={!classId || loading || busy}
                  onChange={(e) => {
                    setIdentity(e.target.value);
                    setPin("");
                  }}
                >
                  <option value="">
                    {loading
                      ? t("正在載入…", "Loading…")
                      : classId && students.length === 0
                        ? t(
                            "此班別／組別暫未有學生",
                            "No students in this class / group",
                          )
                        : t("請選擇你的名字", "Choose your name")}
                  </option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.no} · {lang === "zh" ? s.zh : s.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        <label htmlFor="login-pin">
          {mode === "student" && !qrToken ? "3. " : ""}
          {t("個人 PIN", "Personal PIN")}
        </label>
        <div className="login-pin-row">
          <input
            id="login-pin"
            name="password"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            pattern={mode === "teacher" ? "[0-9]{8}" : "[0-9]{6}"}
            maxLength={mode === "teacher" ? 8 : 6}
            value={pin}
            disabled={busy || (mode === "student" && !identity)}
            placeholder={
              mode === "teacher"
                ? t("8 位數字 PIN", "8-digit PIN")
                : t("6 位數字 PIN", "6-digit PIN")
            }
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
          <button
            className="button primary"
            type="submit"
            disabled={!canSubmit}
          >
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <LockKeyhole size={18} />
            )}{" "}
            {t("登入", "Sign in")}
          </button>
        </div>
        {mode === "teacher" && (
          <div className="teacher-session-choice">
            <label htmlFor="remember-teacher">
              <input
                id="remember-teacher"
                type="checkbox"
                checked={rememberMe}
                disabled={busy}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              {t("維持登入（30 天）", "Keep me signed in (30 days)")}
            </label>
            <small>
              {t(
                "只在私人裝置勾選；不勾選則關閉此分頁後需重新登入，最長 8 小時。",
                "Use on a private device. Otherwise, sign in again after closing this tab; sessions last up to 8 hours.",
              )}
            </small>
          </div>
        )}
      </form>
      {qrStudent && (
        <section className="guest-access">
          <button
            className="button secondary"
            onClick={() => {
              setMode("teacher");
              setPin("");
            }}
          >
            {t("老師登入後加減分", "Sign in as teacher to adjust points")}
          </button>
          <p>
            {t(
              "使用老師平台相同的 8 位 PIN。",
              "Use the same 8-digit PIN as the teacher platform.",
            )}
          </p>
        </section>
      )}
      {loading && (
        <p role="status">
          {t("正在載入登入選項…", "Loading sign-in options…")}
        </p>
      )}
      {qrToken && (
        <button className="text-button" onClick={onClearQr}>
          {t("改用班別及姓名登入", "Sign in by class and name")}
        </button>
      )}
      <p className="demo-help">
        {t(
          "忘記 PIN？請向老師申請重設。連續輸錯 5 次會暫停登入 15 分鐘。",
          "Forgot your PIN? Ask your teacher to reset it. Five incorrect attempts lock sign-in for 15 minutes.",
        )}
      </p>
    </section>
  );
}
