import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCheck,
  GraduationCap,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import "./messages.css";

type Thread = {
  studentId: string;
  zh: string;
  en: string;
  class: string;
  no: string;
  preview: string | null;
  lastSentAt: string | null;
  lastSenderId: string | null;
  unreadCount: number;
};
export type MessageSummary = { unreadCount: number; threads: Thread[] };
type Message = {
  id: string;
  studentId: string;
  senderId: string;
  text: string;
  sentAt: string;
  readAt: string | null;
};
type ThreadPage = { studentId: string; messages: Message[]; hasMore: boolean };
type MessageResponse = {
  user?: { id: string } | null;
  messageBox?: MessageSummary;
  messageThread?: ThreadPage;
  messageReceipt?: { id: string };
  error?: string;
};
type Payload = {
  action: string;
  studentId: string;
  text: string;
  requestId: string;
};

export default function MessageBox({
  summary,
  viewerId,
  teacher,
  lang,
  onSummary,
  onExpired,
}: {
  summary: MessageSummary;
  viewerId: string;
  teacher: boolean;
  lang: "zh" | "en";
  onSummary: (viewerId: string, summary: MessageSummary) => void;
  onExpired: () => Promise<void>;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [selected, setSelected] = useState<string | null>(null),
    [query, setQuery] = useState("");
  const [messages, setMessages] = useState<Message[]>([]),
    [hasMore, setHasMore] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false),
    [sending, setSending] = useState(false),
    [error, setError] = useState(false);
  const target = teacher
    ? (selected ?? summary.threads[0]?.studentId ?? null)
    : viewerId;
  const targetRef = useRef(target);
  targetRef.current = target;
  const mounted = useRef(true),
    reading = useRef(new Set<string>()),
    readThrough = useRef("");
  const sendInFlight = useRef(false);
  const pending = useRef(new Map<string, Payload>());
  const pane = useRef<HTMLDivElement>(null),
    nearBottom = useRef(true),
    olderHeight = useRef<number | null>(null);
  const firstMessage = useRef(true);
  const contact = summary.threads.find((s) => s.studentId === target);
  const text = target ? (drafts[target] ?? "") : "";
  const frozen = !!target && pending.current.has(target);
  const visibleThreads = summary.threads.filter((s) =>
    `${s.zh} ${s.en} ${s.class}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const title =
    teacher && contact
      ? lang === "zh"
        ? contact.zh
        : contact.en
      : t("劉悅琪老師 · Miss Lau", "Miss Lau · 劉悅琪老師");
  const date = (v: string) =>
    new Intl.DateTimeFormat(lang === "zh" ? "zh-HK" : "en-GB", {
      timeZone: "Asia/Hong_Kong",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(v));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const request = useCallback(
    async (body: Record<string, unknown>) => {
      const r = await apiFetch({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const value = (await r.json()) as MessageResponse;
      if (!r.ok || !value.user) {
        if (r.status === 401 || (!value.user && r.ok)) void onExpired();
        throw Error(value.error ?? "REQUEST_FAILED");
      }
      if (mounted.current && value.messageBox)
        onSummary(viewerId, value.messageBox);
      return value;
    },
    [viewerId, onSummary, onExpired],
  );

  function merge(page: ThreadPage) {
    if (!mounted.current || targetRef.current !== page.studentId) return;
    setMessages((old) => {
      const map = new Map(old.map((m) => [m.id, m]));
      for (const m of page.messages)
        map.set(m.id, {
          ...m,
          readAt: m.readAt ?? map.get(m.id)?.readAt ?? null,
        });
      return [...map.values()].sort(
        (a, b) => a.sentAt.localeCompare(b.sentAt) || a.id.localeCompare(b.id),
      );
    });
  }
  const load = useCallback(
    async (studentId: string, beforeId?: string) => {
      if (reading.current.has(studentId)) return;
      reading.current.add(studentId);
      setLoading(true);
      try {
        const r = await request({
          action: "message_thread",
          studentId,
          ...(beforeId ? { beforeId } : {}),
        });
        if (
          r.messageThread &&
          targetRef.current === studentId &&
          mounted.current
        ) {
          if (beforeId) olderHeight.current = pane.current?.scrollHeight ?? 0;
          merge(r.messageThread);
          if (beforeId || firstMessage.current)
            setHasMore(r.messageThread.hasMore);
          setError(false);
        }
      } catch {
        if (mounted.current && targetRef.current === studentId) setError(true);
      } finally {
        reading.current.delete(studentId);
        if (mounted.current && targetRef.current === studentId)
          setLoading(false);
      }
    },
    [request],
  );

  useEffect(() => {
    if (teacher && !selected && target) setSelected(target);
  }, [teacher, selected, target]);

  useEffect(() => {
    setMessages([]);
    setHasMore(false);
    setError(false);
    readThrough.current = "";
    nearBottom.current = true;
    firstMessage.current = true;
    if (target) void load(target);
    const update = () => {
      if (target && document.visibilityState === "visible") void load(target);
    };
    const timer = setInterval(update, 10000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [target, load]);

  useEffect(() => {
    const p = pane.current;
    if (p && olderHeight.current !== null) {
      p.scrollTop = p.scrollHeight - olderHeight.current;
      olderHeight.current = null;
    } else if (p && (firstMessage.current || nearBottom.current))
      p.scrollTop = p.scrollHeight;
    if (messages.length) firstMessage.current = false;
    const incoming = messages
      .filter((m) => m.senderId !== viewerId && !m.readAt)
      .at(-1);
    if (
      !target ||
      !incoming ||
      document.visibilityState !== "visible" ||
      readThrough.current === incoming.id
    )
      return;
    readThrough.current = incoming.id;
    void request({
      action: "message_read",
      studentId: target,
      throughId: incoming.id,
    })
      .then((r) => {
        if (r.messageThread) merge(r.messageThread);
      })
      .catch(() => {
        readThrough.current = "";
      });
  }, [messages, target, viewerId, request]);

  async function send() {
    if (!target || sendInFlight.current || !text.trim()) return;
    sendInFlight.current = true;
    const studentId = target;
    const payload = pending.current.get(studentId) ?? {
      action: "message_send",
      studentId,
      text: text.trim(),
      requestId: crypto.randomUUID(),
    };
    pending.current.set(studentId, payload);
    setSending(true);
    setError(false);
    try {
      const r = await request(payload);
      if (r.messageReceipt?.id !== payload.requestId) throw Error("NO_RECEIPT");
      pending.current.delete(studentId);
      if (mounted.current) {
        setDrafts((old) => ({ ...old, [studentId]: "" }));
        if (targetRef.current === studentId) {
          nearBottom.current = true;
          if (r.messageThread) merge(r.messageThread);
        }
      }
    } catch {
      if (mounted.current) setError(true);
    } finally {
      sendInFlight.current = false;
      if (mounted.current) setSending(false);
    }
  }
  return (
    <section
      className={`messages-space ${teacher ? "teacher-messages" : "student-messages"}`}
      aria-label={t("私人訊息", "Private messages")}
    >
      <div className="messages-privacy">
        <LockKeyhole size={16} />
        {teacher
          ? t(
              "私人對話 · 只有你和這位學生可以閱讀",
              "Private conversation · Only you and this student can read it",
            )
          : t(
              "私人對話 · 只有你和劉老師可以閱讀",
              "Private conversation · Only you and Miss Lau can read it",
            )}
      </div>
      <div className="messages-layout">
        {teacher && (
          <aside
            className="message-inbox"
            aria-label={t("學生對話", "Student conversations")}
          >
            <header>
              <h2>{t("學生訊息", "Student inbox")}</h2>
              <span>
                {summary.unreadCount} {t("則未讀", "unread")}
              </span>
            </header>
            <label className="message-search">
              <Search size={17} />
              <span className="sr-only">
                {t("搜尋學生對話", "Search student conversations")}
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("姓名或班別…", "Name or class…")}
              />
            </label>
            <div className="message-contacts">
              {visibleThreads.map((s) => (
                <button
                  key={s.studentId}
                  className={target === s.studentId ? "selected" : ""}
                  aria-pressed={target === s.studentId}
                  disabled={sending}
                  onClick={() => setSelected(s.studentId)}
                >
                  <span className="message-contact-icon">
                    {s.en
                      .split(" ")
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)}
                  </span>
                  <span className="message-contact-info">
                    <strong>{lang === "zh" ? s.zh : s.en}</strong>
                    <small>
                      {s.class} · {t("學號", "No.")} {s.no}
                    </small>
                    <span>{s.preview}</span>
                  </span>
                  {s.unreadCount > 0 && (
                    <b className="message-unread">{s.unreadCount}</b>
                  )}
                </button>
              ))}
            </div>
            {visibleThreads.length === 0 && (
              <p className="message-inbox-empty">
                {query
                  ? t("找不到這位學生。", "No students found.")
                  : t(
                      "學生傳來訊息後，對話會顯示在這裏。",
                      "Conversations appear here when students send a message.",
                    )}
              </p>
            )}
          </aside>
        )}
        <div className="message-conversation">
          <header className="message-conversation-heading">
            <span className="message-teacher-icon">
              {teacher ? <MessageCircle /> : <GraduationCap />}
            </span>
            <div>
              <h2>
                {target
                  ? title
                  : t(
                      "等候學生的第一封訊息",
                      "Waiting for a student's first message",
                    )}
              </h2>
              <p>
                {teacher
                  ? contact
                    ? `${contact.class} · ${t("學號", "No.")} ${contact.no}`
                    : t(
                        "學生傳來訊息後，可在這裏回覆。",
                        "Reply here when a student sends a message.",
                      )
                  : t(
                      "有問題、想分享，隨時寫給老師。",
                      "Ask a question or share something with your teacher.",
                    )}
              </p>
            </div>
            {target && (
              <button
                className="icon-button"
                disabled={loading}
                aria-label={t("更新對話", "Refresh conversation")}
                onClick={() => void load(target)}
              >
                <RefreshCw size={19} />
              </button>
            )}
          </header>
          <div
            className="message-feed"
            ref={pane}
            aria-label={t("對話內容", "Conversation messages")}
            aria-busy={loading}
            onScroll={() => {
              if (pane.current)
                nearBottom.current =
                  pane.current.scrollHeight -
                    pane.current.scrollTop -
                    pane.current.clientHeight <
                  120;
            }}
          >
            {hasMore && messages[0] && (
              <button
                className="message-older"
                disabled={loading}
                onClick={() => target && void load(target, messages[0].id)}
              >
                {t("載入較舊訊息", "Load older messages")}
              </button>
            )}
            {messages.length === 0 && (
              <div className="message-welcome">
                <MessageCircle size={40} />
                <h3>
                  {loading
                    ? t("正在載入對話…", "Loading conversation…")
                    : t(
                        "一句問候，開始對話。",
                        "A little hello starts a conversation.",
                      )}
                </h3>
                <p>
                  {teacher
                    ? t(
                        "選擇學生的對話，即可閱讀及回覆。",
                        "Select a student's conversation to read and reply.",
                      )
                    : t(
                        "你可以問功課、分享學習心得，或跟劉老師說聲你好。",
                        "Ask about homework, share your learning, or say hello to Miss Lau.",
                      )}
                </p>
              </div>
            )}
            {messages.map((m) => (
              <article
                key={m.id}
                className={`message-bubble ${m.senderId === viewerId ? "outgoing" : "incoming"}`}
              >
                <span className="message-sender">
                  {m.senderId === viewerId
                    ? t("你", "You")
                    : m.senderId === "teacher-01"
                      ? t("劉老師", "Miss Lau")
                      : title}
                </span>
                <p>{m.text}</p>
                <footer>
                  <time dateTime={m.sentAt}>{date(m.sentAt)}</time>
                  {m.senderId === viewerId && (
                    <span>
                      <CheckCheck size={13} />
                      {m.readAt ? t("已讀", "Read") : t("已傳送", "Sent")}
                    </span>
                  )}
                </footer>
              </article>
            ))}
          </div>
          {target && (
            <form
              className="message-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label htmlFor="private-message-text">
                {teacher
                  ? t("回覆學生", "Reply to student")
                  : t("寫訊息給劉老師", "Write to Miss Lau")}
              </label>
              <textarea
                id="private-message-text"
                rows={3}
                maxLength={2000}
                value={text}
                readOnly={sending || frozen}
                onChange={(e) =>
                  setDrafts((old) => ({ ...old, [target]: e.target.value }))
                }
                placeholder={
                  teacher
                    ? t("寫下你的回覆…", "Write your reply…")
                    : t("Miss Lau，你好！", "Hello, Miss Lau!")
                }
              />
              <div className="message-composer-bottom">
                <small>{text.length}/2000</small>
                <button
                  className="button"
                  type="submit"
                  disabled={sending || !text.trim()}
                >
                  <Send size={16} />
                  {sending
                    ? t("傳送中…", "Sending…")
                    : frozen
                      ? t("重試傳送", "Retry send")
                      : t("傳送訊息", "Send message")}
                </button>
              </div>
            </form>
          )}
          {error && (
            <div className="message-error" role="alert">
              {frozen
                ? t(
                    "未能確認是否送出，訊息已保留。請重試，不會重複傳送。",
                    "Delivery is unconfirmed. Your message is kept. Retry safely without sending a duplicate.",
                  )
                : t(
                    "連線暫時失敗，請按更新對話重試。",
                    "Connection failed. Refresh the conversation to try again.",
                  )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
