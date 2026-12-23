import { useState, useEffect, useRef } from "react";
import { X, UsersRound, Check } from "lucide-react";
import { categories, reasons } from "../lib/catalog";
import type { Translator } from "./learning-context";

type Pupil = {
  id: string;
  class: string;
  no: string;
  zh: string;
  en: string;
  balance: number;
};
type Props = {
  students: Pupil[];
  initialClass: string;
  initialQuery: string;
  t: Translator;
  busy: boolean;
  close: () => void;
  submit: (body: Record<string, unknown>, count: number) => Promise<boolean>;
};

export default function TeacherBatch({
  students,
  initialClass,
  initialQuery,
  t,
  busy,
  close,
  submit,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const [room, setRoom] = useState(initialClass),
    [search, setSearch] = useState(initialQuery);
  const [ids, setIds] = useState<string[]>([]);
  const [sign, setSign] = useState(1),
    [amount, setAmount] = useState("5"),
    [reasonId, setReasonId] = useState("participation"),
    [note, setNote] = useState("");
  const [review, setReview] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const roster = [...students].sort(
    (a, b) =>
      a.class.localeCompare(b.class) ||
      a.no.localeCompare(b.no, undefined, { numeric: true }),
  );
  const rooms = [...new Set(roster.map((s) => s.class))];
  const visible = roster.filter(
    (s) =>
      (room === "all" || s.class === room) &&
      (s.zh + s.en + s.class + " " + s.no)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const chosen = roster.filter((s) => ids.includes(s.id));
  const allShown = visible.every((s) => ids.includes(s.id));
  const choices = reasons.filter((r) => r.sign === sign);
  const reason = choices.find((r) => r.id === reasonId) ?? choices[0];
  const delta = Number(amount) * sign;
  const label = (sign > 0 ? "+" : "−") + amount;
  const valid =
    chosen.length > 0 &&
    chosen.length === ids.length &&
    /^\d+$/.test(amount) &&
    Number.isInteger(delta) &&
    Math.abs(delta) >= 1 &&
    Math.abs(delta) <= 1000;
  const title = t("批量加／減分", "Group points");
  function next(id: string) {
    setReview(id);
    setFailed(false);
    dialog.current?.scrollTo(0, 0);
  }
  async function apply() {
    if (!review || busy || pending.current || !valid) return;
    pending.current = true;
    try {
      const ok = await submit(
        {
          action: "points_batch",
          studentIds: [...ids].sort(),
          category: reason.category,
          reason: reason.id,
          delta,
          note: note.trim(),
          requestId: review,
        },
        ids.length,
      );
      if (!ok) setFailed(true);
    } finally {
      pending.current = false;
    }
  }
  return (
    <dialog
      ref={dialog}
      className="group-panel"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>
          <UsersRound size={22} />
          {review ? t("核對名單", "Review selection") : title}
        </h2>
        <button
          className="learn-close"
          disabled={busy}
          aria-label={t("關閉", "Close")}
          onClick={close}
        >
          <X />
        </button>
      </header>
      {!review ? (
        <>
          <div className="group-search">
            <select
              aria-label={t("班別", "Class")}
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            >
              <option value="all">{t("全部班別", "All classes")}</option>
              {rooms.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="search"
              aria-label={t("姓名或學號", "Name or number")}
              placeholder={t("搜尋姓名或學號", "Search name or number")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="group-row">
            <button
              className="text-button"
              disabled={!visible.length}
              onClick={() =>
                setIds(
                  allShown
                    ? ids.filter((id) => !visible.some((s) => s.id === id))
                    : [...new Set([...ids, ...visible.map((s) => s.id)])],
                )
              }
            >
              {allShown && visible.length
                ? t("取消選取此頁", "Deselect shown")
                : t("全選目前結果", "Select all shown")}{" "}
              ({visible.length})
            </button>
            <button className="text-button" onClick={() => setIds([])}>
              {t("清除全部", "Clear all")}
            </button>
          </div>
          <div className="group-grid">
            {visible.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(s.id)}
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? [...ids, s.id]
                        : ids.filter((id) => s.id !== id),
                    )
                  }
                />
                <span>
                  <small>
                    {s.class} · {s.no}
                  </small>
                  {t(s.zh, s.en)}
                </span>
              </label>
            ))}
            {!visible.length && (
              <p>{t("找不到學生", "No matching students")}</p>
            )}
          </div>
          <p>
            {t("已選 " + chosen.length + " 人", "Selected " + chosen.length)} ·{" "}
            {t(
              "其中 " +
                chosen.filter((s) => !visible.includes(s)).length +
                " 人在篩選範圍外",
              chosen.filter((s) => !visible.includes(s)).length +
                " outside this filter",
            )}
          </p>
          <div className="group-sign">
            {[1, -1].map((n) => (
              <button
                key={n}
                aria-pressed={sign === n}
                onClick={() => {
                  setSign(n);
                  setReasonId(
                    reasons.find(
                      (r) => r.sign === n && r.category === reason.category,
                    )?.id ?? "",
                  );
                }}
              >
                {n === 1 ? t("＋ 加分", "＋ Add") : t("－ 減分", "− Deduct")}
              </button>
            ))}
          </div>
          <div className="group-values">
            {[1, 2, 5, 10].map((n) => (
              <button
                key={n}
                aria-pressed={Number(amount) === n}
                onClick={() => setAmount(String(n))}
              >
                {n}
              </button>
            ))}
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="1000"
              step="1"
              aria-label={t("每人分數", "Points each")}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="group-search">
            <select
              aria-label={t("原因", "Reason")}
              value={reason.id}
              onChange={(e) => setReasonId(e.target.value)}
            >
              {categories.map((c) => (
                <optgroup label={t(c.zh, c.en)} key={c.id}>
                  {choices
                    .filter((r) => r.category === c.id)
                    .map((r) => (
                      <option value={r.id} key={r.id}>
                        {t(r.zh, r.en)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <input
              placeholder={t("備註（選填）", "Optional note")}
              aria-label={t("備註", "Note")}
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </>
      ) : (
        <>
          <h3>
            {label} {t("分／人", "pts each")} · {t(reason.zh, reason.en)}
          </h3>
          {note.trim() && <p>{note}</p>}
          <div className="group-list">
            {chosen.map((s) => (
              <div className="group-row" key={s.id}>
                <span>
                  {s.class} · {s.no}　{t(s.zh, s.en)}
                </span>
                <strong>
                  {s.balance} → {s.balance + delta}
                </strong>
              </div>
            ))}
          </div>
          {failed && (
            <p role="alert">
              {t(
                "未能確認結果。請用下方按鈕重試，同一次操作只會入帳一次。",
                "Could not confirm the result. Retry below to avoid duplicate entries.",
              )}
            </p>
          )}
        </>
      )}
      <footer>
        {review && (
          <button
            disabled={busy}
            className="button secondary"
            onClick={() => next("")}
          >
            {t("返回", "Back")}
          </button>
        )}
        <button
          className={"button primary" + (sign < 0 ? " negative" : "")}
          disabled={!valid || busy}
          onClick={() => (review ? void apply() : next(crypto.randomUUID()))}
        >
          {review ? (
            <>
              <Check size={17} />
              {t("確認", "Confirm")}
            </>
          ) : (
            t("核對名單", "Review")
          )}{" "}
          · {ids.length} {t("人", "selected")} {label}
        </button>
      </footer>
    </dialog>
  );
}
