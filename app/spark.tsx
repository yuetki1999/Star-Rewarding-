"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import LoginPanel from "./login-panel";
import SchoolAvatar, { type AvatarProfile } from "./school-avatar";
import AvatarWardrobe, { type Outfit } from "./avatar-wardrobe";
import SelfStudy, { type StudySummary, type StudyResponse } from "./self-study";
import Classmates, { type Classmate } from "./classmates";
import MessageBox, { type MessageSummary } from "./message-box";
import {
  LearningContext,
  WishButton,
  type LearningHome,
} from "./learning-context";
import { StudentHome, WishlistPage } from "./student-home";
import { petPurchase } from "./pet-data";
import "./teacher-tools.css";
import { lazy, Suspense } from "react";
import { Ellipsis, X as CloseMenu } from "lucide-react";
import {
  Award,
  Eye,
  PawPrint,
  UsersRound,
  BarChart3,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Gift,
  GraduationCap,
  Heart,
  History,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Minus,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Upload,
  Users,
  X,
  Pencil,
  NotebookPen,
  BottleWine,
  RefreshCw,
  Globe,
  KeyRound,
  Shirt,
  Flower2,
  MessageCircle,
  Leaf,
  Cookie,
  CupSoda,
  PackageOpen,
  Ruler,
  PenLine,
  Utensils,
} from "lucide-react";
import {
  identities,
  categories,
  reasons,
  gifts as giftCatalog,
} from "../lib/catalog";
import type { Hairstyle } from "./avatar-hair-shop";
const MyMistakes = lazy(() => import("./my-mistakes"));
const TeacherAnalytics = lazy(() => import("./teacher-analytics"));
const StudentNews = lazy(() => import("./student-news"));
const PetGarden = lazy(() => import("./pet-garden"));
const TeacherBatch = lazy(() => import("./teacher-batch"));
type Student = AvatarProfile & {
  id: string;
  zh: string;
  en: string;
  class: string;
  no: string;
  token: string;
  color: string;
  balance: number;
};
type Entry = {
  id: string;
  student_id: string;
  delta: number;
  category: string;
  reason: string;
  note: string;
  actor: string;
  created_at: string;
};
type Booking = {
  id: string;
  student_id: string;
  gift_id: string;
  cost: number;
  slot: string;
  status: string;
  created_at: string;
  friend_count?: number;
};
type GiftType = (typeof giftCatalog)[number];
type Data = {
  preview?: boolean;
  previewBook?: import("./my-mistakes").Book;
  learningHome?: LearningHome | null;
  user: (typeof identities)[number] | null;
  students: Student[];
  classes: string[];
  ledger: Entry[];
  gifts: GiftType[];
  redemptions: Booking[];
  slots: { slot: string; remaining: number }[];
  outfits: Outfit[];
  ownedOutfits: string[];
  hairstyles: Hairstyle[];
  ownedHairstyles: string[];
  selfStudy?: StudySummary | null;
  classmates?: Classmate[];
  serverTime?: string;
  messageBox?: MessageSummary;
};
type Translate = (zh: string, en: string) => string;
const empty: Data = {
  user: null,
  students: [],
  classes: [],
  ledger: [],
  gifts: [],
  redemptions: [],
  slots: [],
  outfits: [],
  ownedOutfits: [],
  hairstyles: [],
  ownedHairstyles: [],
};
const errors: Record<string, [string, string]> = {
  INVALID_PET: [
    "寵物狀態已改變，請重新整理。",
    "Your pet's status changed. Please refresh.",
  ],
  PET_AWAY: ["寵物暫時不在家。", "Your pet is away."],
  PET_HEALTHY: [
    "寵物已經康復，不用買藥。",
    "Your pet is well and needs no medicine.",
  ],
  PET_FIGHT: ["請先分開打架的寵物。", "Separate the fighting pets first."],
  INVALID_PET_NAME: [
    "請輸入 1 至 16 個字的名字。",
    "Choose a name of 1 to 16 characters.",
  ],
  INVALID_GROUP: [
    "請重新核對學生名單。",
    "Please check the selected students.",
  ],
  INVALID_STUDENT: ["找不到此學生。", "Student not found."],
  INVALID_AMOUNT: [
    "請輸入 1 至 1000 的整數。",
    "Enter a whole number from 1 to 1000.",
  ],
  INVALID_REASON: ["請選擇合適的原因。", "Select a valid reason."],
  INVALID_LOGIN: [
    "姓名、班別或 PIN 不正確，請重試。",
    "Incorrect name, class or PIN. Please try again.",
  ],
  LOGIN_LOCKED: [
    "連續輸錯 5 次，請等候 15 分鐘或請老師重設 PIN。",
    "Five incorrect attempts. Wait 15 minutes or ask your teacher to reset the PIN.",
  ],
  INVALID_PIN: ["PIN 格式不正確", "Invalid PIN format"],
  INVALID_HAIR: [
    "請選擇適合目前造型的髮型",
    "Choose a hairstyle for your current avatar style",
  ],
  INVALID_HAIR_COLOR: [
    "請輸入有效的 6 位 HEX 髮色色碼",
    "Enter a valid 6-digit hex hair colour",
  ],
  HAIR_LOCKED: ["請先解鎖這個髮型", "Please unlock this hairstyle first"],
  FREE_HAIR: [
    "這個髮型免費，直接選用即可",
    "This hairstyle is free; select it to use",
  ],
  INVALID_AVATAR: [
    "請選擇有效的造型及服飾",
    "Please choose a valid avatar and outfit",
  ],
  OUTFIT_NOT_IN_SEASON: [
    "這款服飾只在 12 月開放購買，已擁有的服飾可全年換穿。",
    "This outfit is only on sale in December. Owned outfits can be worn all year.",
  ],
  OUTFIT_LOCKED: ["請先購買這套服飾", "Please purchase this outfit first"],
  STUDY_LEVEL_FORBIDDEN: [
    "這個練習未向你的年級開放，請選擇所屬年級的練習。",
    "This exercise is not available for your year group. Choose a practice for your own level.",
  ],
  INVALID_EXERCISE: [
    "找不到這份練習，請重新整理。",
    "Exercise not found. Please refresh.",
  ],
  INVALID_ATTEMPT: [
    "找不到這次練習，請重新開始。",
    "Practice attempt not found. Please start again.",
  ],
  INCOMPLETE_EXERCISE: [
    "請先完成全部題目。時態練習須同時選動詞和時間提示詞。",
    "Complete every question. Tense exercises need both a verb and time indicator.",
  ],
  GAME_RUNNING: [
    "遊戲仍未到 60 秒，請完成遊戲後再取得結果。",
    "The 60-second game is still running. Finish it before checking results.",
  ],
  GAME_ROUND_EXPIRED: [
    "這輪已過時，未儲存的接取不會計分。",
    "This round has expired. Unsaved catches will not count.",
  ],
  INVALID_GAME_ROUND: [
    "未能儲存這次接取，請繼續下一輪。",
    "This catch could not be saved. Continue to the next round.",
  ],
  SPEECH_LOCKED: [
    "請先正確朗讀目前的詞彙，才可繼續。",
    "Say the current word correctly before continuing.",
  ],
  INVALID_SPEECH: [
    "未辨識到有效詞彙，請再錄一次。",
    "No valid word was recognised. Please record again.",
  ],
  REQUEST_CONFLICT: [
    "這次操作已提交，請重新整理查看結果。",
    "This request has already been submitted. Refresh to see the result.",
  ],
  INSUFFICIENT_POINTS: ["積分不足", "Insufficient points"],
  OUT_OF_STOCK: ["禮物已換完", "Gift is out of stock"],
  GIFT_UNAVAILABLE: [
    "這款禮物已下架，請選其他禮物。",
    "This gift is no longer available. Please choose another.",
  ],
  INVALID_FRIEND: [
    "只有午餐獎勵可加分帶多 1 位朋友。",
    "Only the lunch reward supports one extra friend.",
  ],
  SLOT_FULL: ["這個時段已滿，請選另一時段", "This pickup time is full"],
  INVALID_STATUS: [
    "預約狀態已更新，請重新整理",
    "Booking status changed. Please refresh",
  ],
  INVALID_BOOKING: [
    "請選擇有效的領取時段",
    "Please select a valid pickup time",
  ],
  FORBIDDEN: [
    "你沒有執行此操作的權限",
    "You do not have permission for this action",
  ],
  UNAUTHORIZED: ["請重新選擇測試身份", "Please sign in again"],
};
function SparkMascot() {
  return (
    <div className="star-mascot">
      <Star className="mascot-star" />
      <span className="mascot-eye left" />
      <span className="mascot-eye right" />
      <span className="mascot-smile" />
      <span className="mascot-cheek left" />
      <span className="mascot-cheek right" />
    </div>
  );
}
function Avatar({ s }: { s: { en: string; color?: string } & AvatarProfile }) {
  return (
    <span className={"avatar " + (s.color ?? "mint")}>
      <SchoolAvatar profile={s} label={s.en + " avatar"} />
    </span>
  );
}
function GiftArt({ g }: { g: GiftType }) {
  const I =
    (
      {
        pencil: Pencil,
        book: NotebookPen,
        bottle: BottleWine,
        seaweed: Leaf,
        snack: Cookie,
        juice: CupSoda,
        "blind-box": PackageOpen,
        ruler: Ruler,
        pen: PenLine,
        camera: Camera,
        lunch: Utensils,
      } as Record<string, typeof Pencil>
    )[g.icon] ?? Award;
  return (
    <div className={"gift-art " + g.color}>
      <span className="art-orbit" />
      <Star className="art-star a" />
      <Star className="art-star b" />
      <div className="art-object">
        {g.icon === "capybara" ? (
          <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden="true">
            <ellipse
              cx="40"
              cy="68"
              rx="28"
              ry="5"
              fill="#946746"
              opacity=".12"
            />
            <path
              d="M17 48c0-15 9-22 24-22 17 0 25 11 25 25v13H53v-8H31v8H19Z"
              fill="#bf9367"
            />
            <circle cx="27" cy="25" r="7" fill="#aa7955" />
            <circle cx="54" cy="25" r="7" fill="#aa7955" />
            <rect x="19" y="23" width="43" height="32" rx="14" fill="#cba579" />
            <path
              d="M28 38h5m13 0h5"
              stroke="#644d3d"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <ellipse cx="40" cy="45" rx="13" ry="7" fill="#dec39d" />
            <path
              d="M37 43h6m-3 1v4"
              stroke="#785a44"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M23 61v5m34-5v5"
              stroke="#a47652"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <I size={64} strokeWidth={1.4} />
        )}
      </div>
    </div>
  );
}
function QR({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    import("qrcode")
      .then((q) =>
        q.toDataURL(value, {
          scale: 10,
          maskPattern: 0,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#162c36", light: "#ffffff" },
        }),
      )
      .then((v) => {
        if (live) setSrc(v);
      });
    return () => {
      live = false;
    };
  }, [value]);
  return src ? (
    <img className="qr-image" src={src} alt={label} />
  ) : (
    <div className="qr-image loading">
      <LoaderCircle className="spin" />
    </div>
  );
}
function Modal({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: React.ReactNode;
  title: string;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal " + (wide ? "wide" : "")}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header className="modal-header">
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export default function Spark({
  snapshot,
  exitPreview,
}: { snapshot?: Data; exitPreview?: () => void } = {}) {
  const [preview, setPreview] = useState<Data | null>(null);
  const [batch, setBatch] = useState(false);
  const scrollBeforePreview = useRef(0);
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const t = useCallback<Translate>(
    (zh, en) => (lang === "zh" ? zh : en),
    [lang],
  );
  const [data, setData] = useState<Data>(snapshot ?? empty),
    [loading, setLoading] = useState(!snapshot),
    [pendingAction, setBusy] = useState(false),
    busy = pendingAction || !!snapshot,
    [view, setView] = useState("overview");
  const moreMenu = useRef<HTMLDialogElement>(null);
  const [initialExercise, setInitialExercise] = useState<string>();
  const navigate = (to: string) => {
    setInitialExercise(undefined);
    setView(to);
    window.scrollTo(0, 0);
  };
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
      null,
    ),
    [selected, setSelected] = useState<Student | null>(null),
    [qrCards, setQrCards] = useState<Student[] | null>(null),
    [redeem, setRedeem] = useState<GiftType | null>(null),
    [slot, setSlot] = useState(""),
    [confirm, setConfirm] = useState<{ action: string; id: string } | null>(
      null,
    );
  const [query, setQuery] = useState(""),
    [filterClass, setFilterClass] = useState("all"),
    [filterStudent, setFilterStudent] = useState("all"),
    [filterCategory, setFilterCategory] = useState("all"),
    [sign, setSign] = useState(1),
    [category, setCategory] = useState("academic"),
    [reason, setReason] = useState("participation"),
    [amount, setAmount] = useState("5"),
    [note, setNote] = useState("");
  const [withFriend, setWithFriend] = useState(false);
  const [pinStudent, setPinStudent] = useState<Student | null>(null),
    [issuedPin, setIssuedPin] = useState("");
  const [origin, setOrigin] = useState(""),
    [pendingToken, setPendingToken] = useState(""),
    [scanValue, setScanValue] = useState("");
  const requestId = useRef<string | null>(null);
  const mutationEpoch = useRef(0);
  const refreshSequence = useRef(0);
  const updateMessageSummary = useCallback(
    (viewerId: string, summary: MessageSummary) => {
      setData((old) =>
        old.user?.id === viewerId ? { ...old, messageBox: summary } : old,
      );
    },
    [],
  );
  const notify = useCallback(
    (text: string, error = false) => setToast({ text, error }),
    [],
  );
  const refresh = useCallback(async () => {
    if (snapshot) return;
    const epoch = mutationEpoch.current;
    if (epoch % 2 !== 0) return;
    const sequence = ++refreshSequence.current;
    try {
      const r = await apiFetch({ cache: "no-store" }),
        v = (await r.json()) as Data &
          StudyResponse & { error?: string; issuedPin?: string };
      if (!r.ok) throw Error();
      if (
        mutationEpoch.current === epoch &&
        refreshSequence.current === sequence
      )
        setData(v.user ? v : empty);
    } catch {
      notify(
        t(
          "未能載入資料，請檢查網絡後重新整理。",
          "Unable to load data. Check your connection and refresh.",
        ),
        true,
      );
    } finally {
      setLoading(false);
    }
  }, [notify, t, snapshot]);
  useEffect(() => {
    setOrigin(new URL("./", location.href).href.replace(/\/$/, ""));
    setLang(localStorage.getItem("spark-language") === "en" ? "en" : "zh");
    if (!snapshot)
      setPendingToken(
        new URLSearchParams(location.search).get("student") ?? "",
      );
  }, [snapshot]);
  useEffect(() => {
    if (data.user?.role !== "teacher") {
      setPreview(null);
      setBatch(false);
    }
  }, [data.user?.role]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    localStorage.setItem("spark-language", lang);
  }, [lang]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const handler = () => void refresh();
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", handler);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", handler);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);
  useEffect(() => {
    if (
      (view === "classmates" && data.user?.role === "student") ||
      (view === "messages" && data.user)
    )
      void refresh();
  }, [view, data.user?.id, data.user?.role, refresh]);
  useEffect(() => {
    if (!data.user) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [Boolean(data.user), refresh]);
  useEffect(() => {
    if (pendingToken && data.user?.role === "teacher" && data.students.length) {
      const s = data.students.find((s) => s.token === pendingToken);
      if (s) {
        setSelected(s);
        setView("students");
        history.replaceState({}, "", new URL("./", location.href).pathname);
      } else notify(t("無效的學生 QR code", "Invalid student QR code"), true);
      setPendingToken("");
    }
  }, [pendingToken, data, notify, t]);
  async function showStudent(s: Student) {
    if (busy || data.user?.role !== "teacher") return;
    setBusy(true);
    try {
      const r = await apiFetch({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "student_preview", studentId: s.id }),
      });
      const v = (await r.json()) as Data;
      if (
        !r.ok ||
        !v.preview ||
        v.user?.role !== "student" ||
        v.user.id !== s.id ||
        v.students.length !== 1 ||
        v.students[0].id !== s.id
      )
        throw Error();
      scrollBeforePreview.current = window.scrollY;
      setPreview(v);
      window.scrollTo(0, 0);
    } catch {
      notify(
        t(
          "未能預覽學生版，請重新整理。",
          "Unable to preview this student. Please refresh.",
        ),
        true,
      );
      void refresh();
    } finally {
      setBusy(false);
    }
  }
  async function action(body: Record<string, unknown>) {
    if (snapshot) {
      notify(t("學生預覽只供查看。", "This preview is read-only."));
      return null;
    }
    mutationEpoch.current += 1;
    setBusy(true);
    try {
      const r = await apiFetch({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        v = (await r.json()) as Data &
          StudyResponse & { error?: string; issuedPin?: string };
      if (!r.ok) {
        const e = errors[v.error ?? ""];
        notify(
          e
            ? t(...e)
            : t(
                "操作未完成，請重新整理後重試。",
                "Unable to complete. Please refresh and retry.",
              ),
          true,
        );
        return null;
      }
      if (body.action !== "export") {
        const {
          issuedPin: _issuedPin,
          studyAttempt: _studyAttempt,
          studyResult: _studyResult,
          healthyState: _healthyState,
          studySpeech: _studySpeech,
          ...next
        } = v;
        setData(next.user ? next : empty);
      }
      return v;
    } catch {
      notify(
        t(
          "連線失敗，請檢查網絡後重試。",
          "Connection failed. Please try again.",
        ),
        true,
      );
      return null;
    } finally {
      mutationEpoch.current += 1;
      setBusy(false);
    }
  }
  const name = (s: { zh: string; en: string }) => (lang === "zh" ? s.zh : s.en);
  const date = (v: string) =>
    new Intl.DateTimeFormat(lang === "zh" ? "zh-HK" : "en-GB", {
      timeZone: "Asia/Hong_Kong",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(v));
  const qrUrl = (s: Student) => origin + "/?student=" + s.token;
  const activeGifts = data.gifts.filter((g) => g.active !== false);
  const featuredGift = activeGifts[0];
  const redemptionCost = redeem
    ? redeem.cost + (withFriend ? (redeem.friendCost ?? 0) : 0)
    : 0;
  const teacher = data.user?.role === "teacher",
    me = data.students[0],
    pending = data.redemptions.filter((r) => r.status === "reserved").length;
  const visibleStudents = data.students.filter(
    (s) =>
      (filterClass === "all" || s.class === filterClass) &&
      (s.zh + s.en + s.class + " " + s.no)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const nav = [
    { id: "overview", zh: "總覽", en: "Overview", I: LayoutDashboard },
    {
      id: teacher ? "students" : "myqr",
      zh: teacher ? "學生名單" : "我的 QR code",
      en: teacher ? "Students" : "My QR code",
      I: teacher ? Users : QrCode,
    },
    ...(teacher
      ? [
          { id: "scan", zh: "掃碼加分", en: "Scan & reward", I: QrCode },
          {
            id: "analytics",
            zh: "練習分析",
            en: "Practice analysis",
            I: BarChart3,
          },
        ]
      : [
          { id: "study", zh: "自學園地", en: "Self-study garden", I: Flower2 },
          {
            id: "mistakes",
            zh: "個人錯題簿",
            en: "My Mistakes",
            I: NotebookPen,
          },
          { id: "wishlist", zh: "願望清單", en: "Wishlist", I: Heart },
          { id: "garden", zh: "寵物花園", en: "My Pet Garden", I: PawPrint },
          { id: "avatar", zh: "我的 Avatar", en: "My avatar", I: Shirt },
          { id: "classmates", zh: "我的同學", en: "My classmates", I: Users },
        ]),
    {
      id: "messages",
      zh: teacher ? "學生訊息" : "給劉老師的訊息",
      en: teacher ? "Student messages" : "Message Miss Lau",
      I: MessageCircle,
    },
    { id: "gifts", zh: "禮物商店", en: "Gift shop", I: Gift },
    { id: "bookings", zh: "領取預約", en: "Pickup bookings", I: CalendarDays },
    { id: "history", zh: "積分紀錄", en: "Points history", I: History },
  ];
  const primaryNav = teacher
    ? ["overview", "students", "scan", "analytics"]
    : ["overview", "myqr", "study", "mistakes"];
  const compactLabels: Record<string, string> = {
    overview: t("首頁", "Home"),
    students: t("名單", "Students"),
    scan: t("掃碼", "Scan"),
    analytics: t("分析", "Analysis"),
    myqr: t("我的碼", "My QR"),
    study: t("自學", "Study"),
    mistakes: t("錯題簿", "Mistakes"),
  };
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Hong_Kong",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(data.serverTime ?? Date.now())),
  );
  const greeting =
    hour < 5
      ? t("你好，", "Hello, ")
      : hour < 12
        ? t("早晨，", "Good morning, ")
        : hour < 18
          ? t("午安，", "Good afternoon, ")
          : t("晚上好，", "Good evening, ");
  const filtered = data.ledger.filter(
    (e) =>
      (filterStudent === "all" || e.student_id === filterStudent) &&
      (filterCategory === "all" || e.category === filterCategory),
  );
  const reasonName = (e: Entry) =>
    e.category === "pet"
      ? petPurchase(e.reason, t)
      : e.category === "system"
        ? t("測試起始積分", "Starting points")
        : e.category === "self_study"
          ? t("自學練習 · ", "Self-study · ") +
            (e.reason.match(/^p\d+-/)
              ? e.reason.split("-")[0].toUpperCase() + " · "
              : "") +
            name(
              data.selfStudy?.exercises.find((x) => x.id === e.reason) ?? {
                zh:
                  (
                    {
                      "verb-match-completion": "5Blue 動詞對對碰 · 完成獎勵",
                      "verb-match-prize": "5Blue 動詞對對碰 · 每週爭霸獎勵",
                      "p5-bk5a-grammar-quantifiers": "BK 5A · 數量詞",
                      "p5-bk5a-grammar-sequence": "BK 5A · 步驟連接詞",
                      "p5-bk5a-ch5-match": "BK 5A Ch.5 · 圖片配對",
                      "p5-bk5a-ch5-spell": "BK 5A Ch.5 · 看圖串字",
                      "p5-bk5a-ch5-cloze": "BK 5A Ch.5 · 圖片提示填空",
                      "p5-bk5a-ch5-listen": "BK 5A Ch.5 · 聆聽句子填詞",
                      "p3-bk3a-ch6-animal-match": "P3 Ch.6 動物世界 · 圖片配對",
                      "p3-bk3a-ch6-animal-catch": "P3 Ch.6 動物世界 · 捕捉遊戲",
                      "p3-bk3a-ch6-animal-cloze": "P3 Ch.6 動物世界 · 句子填空",
                      "p3-bk3a-ch6-animal-listen":
                        "P3 Ch.6 動物世界 · 聽句子串字",
                      "p5-bk5a-ch6-catch": "Ch.6 健康飲食 · 接食物遊戲",
                      "p5-bk5a-ch6-should-choice":
                        "Ch.6 健康建議 · 選 should / shouldn’t",
                      "p5-bk5a-ch6-should-verbs": "Ch.6 健康建議 · 動詞原形",
                      "p5-bk5a-ch6-should-conversation":
                        "Ch.6 健康建議 · 對話回答",
                      "p5-bk5a-ch6-speak": "Ch.6 健康飲食 · 錄音朗讀",
                      "p5-bk5a-ch6-cloze": "Ch.6 健康飲食 · 圖片句子填空",
                      "p5-bk5a-ch6-listen": "Ch.6 健康飲食 · 聽句子串字",
                      "p5-simple-present": "一般現在式",
                      "p5-present-continuous": "現在進行式",
                      "p5-simple-past": "一般過去式",
                      "p5-future": "未來式",
                      "p5-present-perfect": "現在完成式",
                      "p5-mixed-tenses": "混合時態挑戰",
                      "p3-simple-present": "一般現在式",
                      "p3-present-continuous": "現在進行式",
                      "p3-simple-past": "一般過去式",
                    } as Record<string, string>
                  )[e.reason] ?? e.reason,
                en:
                  (
                    {
                      "verb-match-completion":
                        "5Blue Verb Match · Completion reward",
                      "verb-match-prize":
                        "5Blue Verb Match · Weekly championship prize",
                      "p5-bk5a-grammar-quantifiers": "BK 5A · Quantifiers",
                      "p5-bk5a-ch6-should-choice":
                        "Ch.6 Healthy Eating · Choose should / shouldn’t",
                      "p5-bk5a-ch6-should-verbs":
                        "Ch.6 Healthy Eating · Should + base verb",
                      "p5-bk5a-ch6-should-conversation":
                        "Ch.6 Healthy Eating · Advice conversations",
                      "p5-bk5a-grammar-sequence": "BK 5A · Adverbs of sequence",
                      "p5-bk5a-ch5-match": "BK 5A Ch.5 · Read and match",
                      "p5-bk5a-ch5-spell": "BK 5A Ch.5 · Photo and spelling",
                      "p5-bk5a-ch5-cloze": "BK 5A Ch.5 · Picture-aided blanks",
                      "p5-bk5a-ch5-listen": "BK 5A Ch.5 · Listen and fill",
                      "p3-bk3a-ch6-animal-match":
                        "P3 Animal World · Picture match",
                      "p3-bk3a-ch6-animal-catch":
                        "P3 Animal World · Animal Catch",
                      "p3-bk3a-ch6-animal-cloze":
                        "P3 Animal World · Sentence gaps",
                      "p3-bk3a-ch6-animal-listen":
                        "P3 Animal World · Listen & spell",
                      "p5-bk5a-ch6-catch":
                        "Ch.6 Healthy Eating · Food from the sky",
                      "p5-bk5a-ch6-speak":
                        "Ch.6 Healthy Eating · Look, record & say",
                      "p5-bk5a-ch6-cloze":
                        "Ch.6 Healthy Eating · Picture sentence blanks",
                      "p5-bk5a-ch6-listen":
                        "Ch.6 Healthy Eating · Listen & spell",
                      "p5-simple-present": "Simple present",
                      "p5-present-continuous": "Present continuous",
                      "p5-simple-past": "Simple past",
                      "p5-future": "Future tense",
                      "p5-present-perfect": "Present perfect",
                      "p5-mixed-tenses": "Mixed tenses",
                      "p3-simple-present": "Simple present",
                      "p3-present-continuous": "Present continuous",
                      "p3-simple-past": "Simple past",
                    } as Record<string, string>
                  )[e.reason] ?? e.reason,
              },
            )
          : e.category === "avatar"
            ? t(
                data.hairstyles.some((h) => h.id === e.reason)
                  ? "解鎖髮型 · "
                  : "購買服飾 · ",
                data.hairstyles.some((h) => h.id === e.reason)
                  ? "Hairstyle unlock · "
                  : "Outfit purchase · ",
              ) +
              name(
                data.outfits.find((o) => o.id === e.reason) ??
                  data.hairstyles.find((h) => h.id === e.reason) ?? {
                    zh: e.reason,
                    en: e.reason,
                  },
              )
            : ["redemption", "refund"].includes(e.category)
              ? t(
                  e.category === "refund" ? "取消退款 · " : "兌換 · ",
                  e.category === "refund" ? "Refund · " : "Redeemed · ",
                ) + name(data.gifts.find((g) => g.id === e.reason)!)
              : name(
                  reasons.find((r) => r.id === e.reason) ?? {
                    zh: e.reason,
                    en: e.reason,
                  },
                );
  const categoryName = (v: string) =>
    v === "pet"
      ? t("寵物花園", "My Pet Garden")
      : name(
          categories.find((c) => c.id === v) ?? {
            zh:
              v === "self_study"
                ? "自學園地"
                : v === "avatar"
                  ? "造型購買"
                  : v === "system"
                    ? "系統"
                    : v === "refund"
                      ? "退款"
                      : "禮物兌換",
            en:
              v === "self_study"
                ? "Self-study"
                : v === "avatar"
                  ? "Avatar purchases"
                  : v === "system"
                    ? "System"
                    : v === "refund"
                      ? "Refund"
                      : "Redemption",
          },
        );
  function openPoints(s: Student) {
    setSelected(s);
    setSign(1);
    setCategory("academic");
    setReason("participation");
    setAmount("5");
    setNote("");
    requestId.current = null;
  }
  function changeCategory(v: string, sgn = sign) {
    setCategory(v);
    setSign(sgn);
    setReason(reasons.find((r) => r.category === v && r.sign === sgn)!.id);
    requestId.current = null;
  }
  function scanResult(value: string) {
    let token = value.trim();
    try {
      const u = new URL(token);
      if (u.origin !== new URL(origin).origin) throw Error();
      token = u.searchParams.get("student") ?? "";
    } catch {
      if (!token.startsWith("ss-")) {
        notify(
          t(
            "請掃描本系統的學生 QR code",
            "Please scan a Star Rewarding QR code",
          ),
          true,
        );
        return;
      }
    }
    const s = data.students.find((s) => s.token === token);
    if (s) {
      openPoints(s);
      notify(t("已識別學生：", "Student found: ") + name(s));
    } else notify(t("找不到這個學生", "Student not found"), true);
  }
  function download(content: string, file: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function backup() {
    const r = await action({ action: "export" });
    if (r)
      download(
        JSON.stringify(r, null, 2),
        "student-spark-backup.json",
        "application/json",
      );
  }
  function csv() {
    const cell = (v: unknown) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@\-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const rows = [
      ["Time UTC", "Student", "Points", "Category", "Reason", "Note", "Actor"],
      ...filtered.map((e) => [
        e.created_at,
        name(data.students.find((s) => s.id === e.student_id)!),
        e.delta,
        categoryName(e.category),
        reasonName(e),
        e.note,
        e.actor,
      ]),
    ];
    download(
      "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"),
      "student-spark-ledger.csv",
      "text/csv;charset=utf-8",
    );
  }
  function ledger(entries: Entry[]) {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("學生 / 時間", "Student / time")}</th>
              <th>{t("原因", "Reason")}</th>
              <th>{t("類別", "Category")}</th>
              <th>{t("積分", "Points")}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const s = data.students.find((s) => s.id === e.student_id)!;
              return (
                <tr key={e.id}>
                  <td>
                    <div className="table-student">
                      <Avatar s={s} />
                      <div>
                        <strong>{name(s)}</strong>
                        <small>{date(e.created_at)}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong className="reason-title">{reasonName(e)}</strong>
                    <small>
                      {e.note ||
                        (e.actor === "teacher-01"
                          ? name(identities[0])
                          : e.actor === "system"
                            ? t("系統", "System")
                            : e.actor === "qr_scan"
                              ? t("QR 掃碼（免登入）", "QR scan (no login)")
                              : t("學生操作", "Student action"))}
                    </small>
                    {e.note && e.actor === "qr_scan" && (
                      <small>
                        {t("QR 掃碼（免登入）", "QR scan (no login)")}
                      </small>
                    )}
                  </td>
                  <td>
                    <span className={"pill " + e.category}>
                      {categoryName(e.category)}
                    </span>
                  </td>
                  <td>
                    <strong className={e.delta > 0 ? "positive" : "negative"}>
                      {e.delta > 0 ? "+" : ""}
                      {e.delta}
                    </strong>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!entries.length && (
          <div className="empty">
            <History />
            <p>
              {t(
                "還沒有紀錄，成長可以由今天開始。",
                "No records yet. Your journey starts today.",
              )}
            </p>
          </div>
        )}
      </div>
    );
  }
  if (teacher && preview)
    return (
      <Spark
        key={preview.user?.id}
        snapshot={preview}
        exitPreview={() => {
          setPreview(null);
          requestAnimationFrame(() =>
            window.scrollTo(0, scrollBeforePreview.current),
          );
        }}
      />
    );
  return (
    <LearningContext.Provider
      value={
        !teacher && me && data.selfStudy && data.learningHome
          ? {
              home: data.learningHome,
              preview: !!snapshot,
              summary: data.selfStudy,
              t,
              lang,
              action,
              busy,
              navigate,
              refresh,
              balance: me.balance,
              gifts: data.gifts,
              outfits: data.outfits,
              unread: data.messageBox?.unreadCount ?? 0,
              launch: (id) => {
                if (snapshot) {
                  navigate("study");
                  return;
                }
                setInitialExercise(id);
                setView("study");
                window.scrollTo(0, 0);
              },
            }
          : null
      }
    >
      <div className="app-shell">
        <aside className="sidebar">
          <button className="brand" onClick={() => setView("overview")}>
            <span className="brand-icon">
              <Sparkles />
            </span>
            <span>
              星賞<span className="brand-en">STAR REWARDING</span>
            </span>
          </button>
          <span className="workspace-label">
            {t("讓成長，閃閃發光", "SMALL EFFORTS. BIG SPARKS.")}
          </span>
          <nav aria-label="Main navigation">
            {nav.map((n) => (
              <button
                key={n.id}
                className={
                  "nav-item " +
                  (primaryNav.includes(n.id) ? "" : "nav-extra ") +
                  (view === n.id ? "active" : "")
                }
                onClick={() => navigate(n.id)}
              >
                <n.I size={20} />
                <span className="nav-wide">{t(n.zh, n.en)}</span>
                <span className="nav-short">{compactLabels[n.id]}</span>
                {n.id === "mistakes" && !!data.selfStudy?.mistakes?.due && (
                  <span className="nav-count">
                    {data.selfStudy.mistakes.due}
                  </span>
                )}
                {n.id === "bookings" && pending > 0 && (
                  <span className="nav-count">{pending}</span>
                )}
                {n.id === "messages" &&
                  (data.messageBox?.unreadCount ?? 0) > 0 && (
                    <span
                      className="nav-count"
                      aria-label={t("未讀訊息", "Unread messages")}
                    >
                      {data.messageBox?.unreadCount}
                    </span>
                  )}
              </button>
            ))}
            <button
              className={
                "nav-item nav-more " +
                (!primaryNav.includes(view) ? "active" : "")
              }
              onClick={() => moreMenu.current?.showModal()}
            >
              <Ellipsis />
              <span>{t("更多", "More")}</span>
              {!!data.messageBox?.unreadCount && (
                <span className="nav-count">{data.messageBox.unreadCount}</span>
              )}
            </button>
          </nav>
          <div className="sidebar-bottom">
            <div className="little-note">
              <Star />
              <p>
                {t("看見努力的每一步", "Every little effort counts.")}
                <small>
                  {t(
                    "鼓勵，是成長的開始。",
                    "A little encouragement goes a long way.",
                  )}
                </small>
              </p>
            </div>
            <span className="mode-label">
              <ShieldCheck size={15} />
              {t("測試環境 · 雲端儲存", "Test environment · Cloud storage")}
            </span>
          </div>
        </aside>
        <div className="main-shell">
          {snapshot && me && (
            <div className="teacher-preview">
              <span>
                <Eye size={17} />
                {t("學生預覽 · 只供查看", "Student preview · Read only")} ·{" "}
                {me.class} {me.no} {name(me)}
              </span>
              <button onClick={exitPreview}>
                {t("結束預覽", "Exit preview")}
              </button>
            </div>
          )}
          <header className="topbar">
            <div className="breadcrumb">
              {t("星賞 Star Rewarding", "Star Rewarding")}
              <ChevronRight size={14} />
              <strong>{name(nav.find((n) => n.id === view) ?? nav[0])}</strong>
            </div>
            <div className="top-actions">
              <button
                className="lang-button"
                onClick={() => setLang(lang === "zh" ? "en" : "zh")}
              >
                <Globe size={16} />
                {lang === "zh" ? "English" : "中文"}
              </button>
              {data.user && (
                <>
                  <div className="user-info">
                    <span className="user-initial">
                      {teacher ? (
                        <GraduationCap size={20} />
                      ) : (
                        <SchoolAvatar
                          profile={me ?? {}}
                          label={name(data.user) + " avatar"}
                        />
                      )}
                    </span>
                    <span>
                      <strong>{name(data.user)}</strong>
                      <small>
                        {teacher ? t("老師", "Teacher") : t("學生", "Student")}
                      </small>
                    </span>
                  </div>
                  {!snapshot && (
                    <button
                      className="icon-button"
                      aria-label={t("登出", "Sign out")}
                      disabled={busy}
                      onClick={async () => {
                        if (await action({ action: "logout" })) {
                          setView("overview");
                          setSelected(null);
                          setPinStudent(null);
                          setIssuedPin("");
                        }
                      }}
                    >
                      <LogOut size={18} />
                    </button>
                  )}
                </>
              )}
            </div>
          </header>
          <main>
            {loading ? (
              <div className="loading-page">
                <LoaderCircle className="spin" size={34} />
                <p>{t("正在載入成長旅程…", "Loading your growth journey…")}</p>
              </div>
            ) : !data.user ? (
              <div className={"welcome " + (pendingToken ? "qr-welcome" : "")}>
                {!pendingToken && (
                  <>
                    <span className="eyebrow">
                      <Sparkles size={16} />
                      <span className="everyday-label">
                        {t("歡迎來到星賞", "WELCOME TO STAR REWARDING")}
                      </span>
                      <span className="season-label">
                        {t("聖誕快樂 · 歡迎來到星賞", "Merry Christmas!")}
                      </span>
                    </span>
                    <h1>
                      {t("每一份努力，", "Every little effort,")}
                      <br />
                      <em>{t("都值得被看見。", "deserves to shine.")}</em>
                    </h1>
                    <p>
                      {t(
                        "從一句鼓勵開始，讓學習成為值得期待的旅程。",
                        "Turn encouragement into a learning journey worth looking forward to.",
                      )}
                    </p>
                    <div className="welcome-confetti" aria-hidden="true">
                      <span className="candy-orbit" />
                      <SparkMascot />
                      <span className="candy-pill coral">
                        <Heart size={19} /> Kindness
                      </span>
                      <span className="candy-pill mint">
                        <BookOpen size={18} /> Learning
                      </span>
                      <span className="candy-pill yellow">
                        <Award size={18} /> Shine on!
                      </span>
                      <span className="confetti c1">✦</span>
                      <span className="confetti c2">✧</span>
                      <span className="confetti c3">✦</span>
                    </div>
                  </>
                )}
                <LoginPanel
                  lang={lang}
                  busy={busy}
                  qrToken={pendingToken}
                  onClearQr={() => {
                    setPendingToken("");
                    history.replaceState(
                      {},
                      "",
                      new URL("./", location.href).pathname,
                    );
                  }}
                  onLogin={async (body) => {
                    const result = await action(body);
                    if (result) {
                      setView("overview");
                      if (result.user?.role === "student") {
                        setPendingToken("");
                        history.replaceState(
                          {},
                          "",
                          new URL("./", location.href).pathname,
                        );
                      }
                      return true;
                    }
                    return false;
                  }}
                />
                <div className="welcome-features">
                  <span>
                    <QrCode />
                    {t("掃碼，隨時鼓勵", "Scan & encourage")}
                  </span>
                  <span>
                    <Gift />
                    {t("積分，換取小確幸", "Points into possibilities")}
                  </span>
                  <span>
                    <Heart />
                    {t("記錄，每一步成長", "Celebrate every step")}
                  </span>
                </div>
                {pendingToken && (
                  <div className="info-banner">
                    {t(
                      "學生請輸入個人 PIN；老師須以老師 PIN 登入後，才能為此學生加減分。",
                      "Students: enter your personal PIN. Teachers must sign in with their teacher PIN before adjusting points.",
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="page-heading">
                  <div>
                    <span className="eyebrow">
                      <span className="everyday-label">
                        {teacher ? "TEACHER WORKSPACE" : "MY GROWTH JOURNEY"}
                      </span>
                      <span className="season-label">
                        ❄ Merry Christmas! ❄
                      </span>
                    </span>
                    <h1>
                      {view === "overview" && !teacher
                        ? greeting + data.user.en.split(" ")[0] + "! 👋"
                        : view === "overview"
                          ? t("你好，", "Hello, ") +
                            name(data.user) +
                            (lang === "zh" ? "。" : "!")
                          : name(nav.find((n) => n.id === view) ?? nav[0])}
                      {view === "overview" && teacher && (
                        <span className="greeting-star">✦</span>
                      )}
                    </h1>
                    <p>
                      {view === "overview" && !teacher
                        ? null
                        : view === "garden"
                          ? t(
                              "和小夥伴玩耍，照顧牠們的日常需要。",
                              "Play together and look after your little friends.",
                            )
                          : view === "mistakes"
                            ? t(
                                "看懂上次的錯誤，在不同日子試着自己答對。",
                                "Learn from each mistake and try again on different days.",
                              )
                            : view === "wishlist"
                              ? t(
                                  "選一個心願，看看離目標還有多遠。",
                                  "Pick a favourite and follow your progress.",
                                )
                              : view === "overview"
                                ? t(
                                    "一點鼓勵，點亮學生的無限可能。",
                                    "A little encouragement opens up a world of possibilities.",
                                  )
                                : view === "analytics"
                                  ? t(
                                      "從答對率、錯題及進步紀錄，找到下一步教學重點。",
                                      "Use accuracy, missed questions and progress to plan the next teaching step.",
                                    )
                                  : view === "study"
                                    ? t(
                                        "完成所屬年級的英文時態、詞彙及文法練習，累積學習積分。",
                                        "Practise English tenses, vocabulary and grammar for your year group and earn learning points.",
                                      )
                                    : view === "messages"
                                      ? t(
                                          teacher
                                            ? "閱讀學生的心聲，回覆每一份分享。"
                                            : "問問題、分享心情，給劉老師留一句話。",
                                          teacher
                                            ? "Read your students' messages and reply to their stories."
                                            : "Ask a question or share a little moment with Miss Lau.",
                                        )
                                      : view === "classmates"
                                        ? t(
                                            "看看同班同學的最新造型，一起閃閃發光。",
                                            "See your classmates' latest looks and shine together.",
                                          )
                                        : view === "gifts"
                                          ? t(
                                              "把努力累積的積分，換成喜歡的小禮物。",
                                              "Turn hard-earned points into something you love.",
                                            )
                                          : view === "scan"
                                            ? t(
                                                "掃描學生個人 QR code，即可記錄加分或減分。",
                                                "Scan a personal student QR code to adjust points.",
                                              )
                                            : view === "bookings"
                                              ? t(
                                                  "每份期待，準時到來。所有時間均為香港時間。",
                                                  "Good things are on their way. All times are Hong Kong time.",
                                                )
                                              : t(
                                                  "每一份付出，都是成長的足跡。",
                                                  "Every effort leaves a little mark of growth.",
                                                )}
                    </p>
                  </div>
                  <div className="heading-actions">
                    {view === "overview" &&
                      data.user.role === "student" &&
                      me &&
                      data.selfStudy && (
                        <Suspense fallback={null}>
                          <StudentNews
                            key={me.id}
                            preview={!!snapshot}
                            studentId={me.id}
                            ledger={data.ledger}
                            summary={data.selfStudy}
                            lang={lang}
                            history={() => navigate("history")}
                            launch={(id) => {
                              if (snapshot) return;
                              setInitialExercise(id);
                              setView("study");
                              window.scrollTo(0, 0);
                            }}
                          />
                        </Suspense>
                      )}
                    {teacher && view === "overview" && (
                      <button
                        className="button primary"
                        onClick={() => setView("scan")}
                      >
                        <QrCode size={19} />
                        {t("掃碼加分", "Scan & reward")}
                      </button>
                    )}
                    {teacher &&
                      (view === "students" || view === "overview") && (
                        <button
                          className="button primary"
                          disabled={busy}
                          onClick={() => setBatch(true)}
                        >
                          <UsersRound size={19} />
                          {t("批量加／減分", "Group points")}
                        </button>
                      )}
                    {teacher && view === "students" && (
                      <button
                        className="button secondary"
                        disabled={visibleStudents.length === 0}
                        onClick={() => setQrCards(visibleStudents)}
                      >
                        <QrCode size={18} />
                        {filterClass === "all"
                          ? t("列印學生 QR code", "Print QR cards")
                          : `${filterClass} · ${t("列印 QR code", "Print QR cards")}`}
                      </button>
                    )}
                    {view === "history" && (
                      <button className="button secondary" onClick={csv}>
                        <Download size={18} />
                        {t("匯出 CSV", "Export CSV")}
                      </button>
                    )}
                  </div>
                </div>
                {view === "overview" && (
                  <>
                    {!teacher && me && data.learningHome && data.selfStudy && (
                      <StudentHome key={me.id} />
                    )}
                    {!teacher && me && (
                      <section className="panel my-avatar-summary">
                        <SchoolAvatar
                          profile={me}
                          label={name(me) + " avatar"}
                        />
                        <div>
                          <span className="eyebrow">MY AVATAR</span>
                          <h2>{t("我的星賞造型", "My Star Rewarding look")}</h2>
                          <p>
                            {t(
                              "自選造型、髮型、髮色及服飾，展現你的個性。",
                              "Choose your avatar style, hairstyle, hair colour and outfits.",
                            )}
                          </p>
                          <button
                            className="button secondary"
                            onClick={() => setView("avatar")}
                          >
                            <Shirt size={18} />
                            {t("更換造型及服飾", "Style my avatar")}
                          </button>
                        </div>
                      </section>
                    )}
                    {teacher && (
                      <section className="hero-banner">
                        <div>
                          <span className="hero-tag">
                            <Sparkles size={15} />
                            {t(
                              "每一天，進步一點點",
                              "A LITTLE BETTER, EVERY DAY",
                            )}
                          </span>
                          <h2>
                            {teacher
                              ? t(
                                  "今天，也讓努力被看見。",
                                  "Make their effort shine.",
                                )
                              : t(
                                  "小小努力，成就閃亮的你。",
                                  "Small steps. A brighter you.",
                                )}
                          </h2>
                          <p>
                            {teacher
                              ? t(
                                  "學科、行為、活動 — 每一份進步都值得鼓勵。",
                                  "Learning, kindness and activities — every step deserves recognition.",
                                )
                              : t(
                                  "參與課堂、幫助同學、勇於嘗試，每一點都算數。",
                                  "Joining in, helping others, trying something new — it all counts.",
                                )}
                          </p>
                          <button
                            className="button hero-button"
                            onClick={() =>
                              setView(teacher ? "students" : "gifts")
                            }
                          >
                            {teacher ? <Users size={17} /> : <Gift size={17} />}{" "}
                            {teacher
                              ? t("查看學生", "Meet your students")
                              : t("探索禮物商店", "Explore the gift shop")}
                          </button>
                        </div>
                        <div className="hero-art" aria-hidden="true">
                          <div className="hero-circle" />
                          <Star className="hero-spark one" />
                          <Sparkles className="hero-spark two" />
                          <SparkMascot />
                          <span className="art-label">
                            <TrendingUp size={18} />
                            {t("成長，正在發生", "Growing, every day")}
                          </span>
                          <span className="tiny-star">✧</span>
                        </div>
                      </section>
                    )}
                    <div className="stats-grid">
                      <article className="stat">
                        <span className="stat-icon mint">
                          {teacher ? <Users /> : <Star />}
                        </span>
                        <span>
                          {teacher
                            ? t("學生", "Students")
                            : t("可用積分", "Available points")}
                          <strong>
                            {teacher ? data.students.length : me?.balance}
                            <small>
                              {teacher ? t("位", "students") : t("分", "pts")}
                            </small>
                          </strong>
                        </span>
                        <small>
                          {teacher
                            ? t(
                                "每個人都有獨一無二的光芒",
                                "Each student has a spark",
                              )
                            : t(
                                "繼續努力，解鎖更多禮物",
                                "Keep going. More rewards await.",
                              )}
                        </small>
                      </article>
                      <article className="stat">
                        <span className="stat-icon lavender">
                          <TrendingUp />
                        </span>
                        <span>
                          {t("累計獎勵積分", "Points awarded")}
                          <strong>
                            {data.ledger
                              .filter(
                                (e) =>
                                  e.delta > 0 &&
                                  (e.category === "self_study" ||
                                    categories.some(
                                      (c) => c.id === e.category,
                                    )),
                              )
                              .reduce((a, e) => a + e.delta, 0)}
                            <small>{t("分", "pts")}</small>
                          </strong>
                        </span>
                        <small>
                          {t(
                            "不包括起始積分及兌換退款",
                            "Excludes starting points and refunds",
                          )}
                        </small>
                      </article>
                      <article className="stat">
                        <span className="stat-icon peach">
                          <Gift />
                        </span>
                        <span>
                          {t("待領取禮物", "Upcoming pickups")}
                          <strong>
                            {pending}
                            <small>{t("份", "gifts")}</small>
                          </strong>
                        </span>
                        <button
                          className="text-button"
                          onClick={() => setView("bookings")}
                        >
                          {t("查看領取預約", "View pickup bookings")}
                          <ChevronRight size={14} />
                        </button>
                      </article>
                    </div>
                    <div className="overview-columns">
                      <section className="panel">
                        <div className="section-heading">
                          <div>
                            <h2>
                              {teacher
                                ? t("學生的閃亮時刻", "Your shining students")
                                : t("我的成長足跡", "My growth in points")}
                            </h2>
                            <p>
                              {t(
                                "每一點進步，都值得肯定",
                                "A little recognition goes a long way",
                              )}
                            </p>
                          </div>
                          <button
                            className="text-button"
                            onClick={() =>
                              setView(teacher ? "students" : "history")
                            }
                          >
                            {t("查看全部", "View all")}
                            <ChevronRight size={14} />
                          </button>
                        </div>
                        {teacher
                          ? data.students.map((s) => (
                              <div className="student-row" key={s.id}>
                                <Avatar s={s} />
                                <div className="student-row-name">
                                  <strong>{name(s)}</strong>
                                  <small>
                                    {s.class} · {t("學號", "No.")} {s.no}
                                  </small>
                                </div>
                                <span className="row-balance">
                                  <Star size={14} />
                                  {s.balance}
                                </span>
                                <button
                                  className="round-add"
                                  onClick={() => openPoints(s)}
                                  aria-label={
                                    t("為", "Reward ") +
                                    name(s) +
                                    t("加減分", "")
                                  }
                                >
                                  <Plus size={20} />
                                </button>
                              </div>
                            ))
                          : [
                              ...categories,
                              {
                                id: "self_study",
                                zh: "自我學習",
                                en: "Self-study",
                              },
                            ].map((c) => {
                              const net = data.ledger
                                .filter((e) => e.category === c.id)
                                .reduce((a, e) => a + e.delta, 0);
                              const I =
                                c.id === "academic"
                                  ? BookOpen
                                  : c.id === "behavior"
                                    ? Heart
                                    : c.id === "self_study"
                                      ? Flower2
                                      : Award;
                              return (
                                <div className="growth-row" key={c.id}>
                                  <span
                                    className={
                                      "stat-icon " +
                                      (c.id === "self_study" ? "mint" : c.id)
                                    }
                                  >
                                    <I />
                                  </span>
                                  <div>
                                    <strong>{name(c)}</strong>
                                    <div className="growth-track">
                                      <span
                                        style={{
                                          width:
                                            Math.min(100, Math.max(2, net)) +
                                            "%",
                                        }}
                                      />
                                    </div>
                                  </div>
                                  <strong>
                                    {net} <small>{t("分", "pts")}</small>
                                  </strong>
                                </div>
                              );
                            })}
                      </section>
                      <section className="panel quick-panel">
                        <div className="section-heading">
                          <div>
                            <h2>
                              {t(
                                "小小心意，大大動力",
                                "Little gifts, big motivation",
                              )}
                            </h2>
                            <p>
                              {t(
                                "讓努力，有值得期待的回報",
                                "Something to look forward to",
                              )}
                            </p>
                          </div>
                          <Gift size={21} />
                        </div>
                        {featuredGift && (
                          <div className="featured">
                            <GiftArt g={featuredGift} />
                            <div>
                              <span className="eyebrow">
                                {t("人氣小獎勵", "A LITTLE FAVORITE")}
                              </span>
                              <h2>{name(featuredGift)}</h2>
                              <p>
                                <Star size={15} />
                                {featuredGift.cost}{" "}
                                {t("分，換一份小確幸", "points of happiness")}
                              </p>
                              <button
                                className="button secondary"
                                onClick={() => setView("gifts")}
                              >
                                {t("探索禮物", "Explore gifts")}
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    </div>
                    <section className="panel recent">
                      <div className="section-heading">
                        <div>
                          <h2>
                            {t("最近的成長足跡", "Recent little milestones")}
                          </h2>
                          <p>
                            {t(
                              "一點一滴，累積更好的自己",
                              "A little better, one moment at a time",
                            )}
                          </p>
                        </div>
                        <button
                          className="text-button"
                          onClick={() => setView("history")}
                        >
                          {t("全部紀錄", "All records")}
                          <ChevronRight size={14} />
                        </button>
                      </div>
                      {ledger(data.ledger.slice(0, 5))}
                    </section>
                  </>
                )}
                {view === "students" && (
                  <>
                    <section
                      className="panel class-panel"
                      aria-label={t("班別／組別", "Classes / groups")}
                    >
                      <div className="section-heading">
                        <div>
                          <h2>{t("班別／組別", "Classes / groups")}</h2>
                          <p>
                            {data.classes?.length ?? 0}{" "}
                            {t(
                              "個已建立班別／組別",
                              "classes / groups created",
                            )}
                          </p>
                        </div>
                        <GraduationCap size={24} />
                      </div>
                      <div className="class-filters">
                        {["all", ...(data.classes ?? [])].map((c) => (
                          <button
                            key={c}
                            className={
                              "class-filter " +
                              (filterClass === c ? "active" : "")
                            }
                            aria-pressed={filterClass === c}
                            onClick={() => setFilterClass(c)}
                          >
                            <strong>
                              {c === "all"
                                ? t("全部班別／組別", "All classes / groups")
                                : c}
                            </strong>
                            <span>
                              {
                                data.students.filter(
                                  (s) => c === "all" || s.class === c,
                                ).length
                              }{" "}
                              {t("位學生", "students")}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                    <div className="toolbar">
                      <div className="search-field">
                        <Search size={18} />
                        <input
                          aria-label={t("搜尋學生", "Search students")}
                          placeholder={t(
                            "搜尋姓名、班別或學號",
                            "Search name, class or number",
                          )}
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      </div>
                      <span className="muted">
                        {visibleStudents.length} {t("位學生", "students")}
                      </span>
                    </div>
                    <div className="student-grid">
                      {visibleStudents.map((s) => (
                        <article className="panel student-card" key={s.id}>
                          <div className="student-card-top">
                            <Avatar s={s} />
                            <span className="pill neutral">
                              {s.class} · {s.no}
                            </span>
                          </div>
                          <h2>{name(s)}</h2>
                          <p>{lang === "zh" ? s.en : s.zh}</p>
                          <div className="student-points">
                            <Star size={20} />
                            <strong>{s.balance}</strong>
                            <span>{t("可用積分", "available points")}</span>
                          </div>
                          <div className="student-card-actions">
                            <button
                              className="button primary"
                              onClick={() => openPoints(s)}
                            >
                              <Plus size={18} />
                              {t("加分 / 減分", "Adjust points")}
                            </button>
                            <button
                              className="button secondary square"
                              onClick={() => setQrCards([s])}
                              aria-label={t("顯示 QR code", "Show QR code")}
                            >
                              <QrCode size={20} />
                            </button>
                          </div>
                          <button
                            className="text-button student-pin-reset"
                            disabled={busy}
                            onClick={() => void showStudent(s)}
                          >
                            <Eye size={16} />
                            {t("預覽學生版", "Preview as student")}
                          </button>
                          <button
                            className="text-button student-pin-reset"
                            onClick={() => {
                              setPinStudent(s);
                              setIssuedPin("");
                            }}
                          >
                            <KeyRound size={15} />
                            {t("重設學生 PIN", "Reset student PIN")}
                          </button>
                        </article>
                      ))}
                    </div>
                    {visibleStudents.length === 0 && (
                      <div className="panel empty spacious">
                        <Users size={30} />
                        <h2>
                          {query
                            ? t("找不到符合的學生", "No matching students")
                            : t(
                                "此班別／組別暫時沒有學生",
                                "This class / group has no students yet",
                              )}
                        </h2>
                        <p>
                          {t(
                            "班別／組別已建立，可稍後加入學生。",
                            "The class / group is ready for students to be added.",
                          )}
                        </p>
                      </div>
                    )}
                  </>
                )}
                {view === "scan" && (
                  <div className="scan-layout">
                    <section className="panel">
                      <Scanner t={t} onResult={scanResult} />
                      <div className="scan-manual">
                        <label htmlFor="scan-token">
                          {t(
                            "或貼上 QR 連結 / 學生識別碼",
                            "Or paste a QR link / student token",
                          )}
                        </label>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            scanResult(scanValue);
                          }}
                        >
                          <input
                            id="scan-token"
                            value={scanValue}
                            onChange={(e) => setScanValue(e.target.value)}
                            placeholder="ss-a7f28c01"
                            required
                          />
                          <button className="button primary">
                            {t("尋找學生", "Find student")}
                          </button>
                        </form>
                      </div>
                    </section>
                    <section className="panel scan-help">
                      <span className="stat-icon mint">
                        <QrCode />
                      </span>
                      <h2>
                        {t(
                          "把鼓勵，放在手心。",
                          "Encouragement, in your hands.",
                        )}
                      </h2>
                      <ol>
                        <li>
                          {t(
                            "開啟學生個人 QR code 或列印學生卡。",
                            "Open a student QR code or print a student card.",
                          )}
                        </li>
                        <li>
                          {t(
                            "老師使用手機相機掃描，或開啟本頁的相機。",
                            "Use a phone camera, or start the camera here.",
                          )}
                        </li>
                        <li>
                          {t(
                            "選擇原因及分數，確認後即時儲存。",
                            "Choose a reason and points, then confirm to save.",
                          )}
                        </li>
                      </ol>
                      <p>
                        {t(
                          "相機需要 HTTPS 及相機權限，也可上傳 QR code 圖片。",
                          "Camera needs HTTPS and permission. You can also upload a QR image.",
                        )}
                      </p>
                      <button
                        className="button secondary"
                        onClick={() => setQrCards(data.students)}
                      >
                        <QrCode size={18} />
                        {t(
                          `顯示 ${data.students.length} 張學生卡`,
                          `Show all ${data.students.length} QR cards`,
                        )}
                      </button>
                    </section>
                  </div>
                )}
                {view === "analytics" && teacher && data.user && (
                  <Suspense
                    fallback={<p>{t("正在整理分析…", "Loading analysis…")}</p>}
                  >
                    <TeacherAnalytics
                      key={data.user.id}
                      viewerId={data.user.id}
                      students={data.students}
                      classes={data.classes}
                      lang={lang}
                      serverTime={data.serverTime}
                      onExpired={refresh}
                    />
                  </Suspense>
                )}
                {view === "mistakes" && me && !teacher && data.learningHome && (
                  <Suspense
                    fallback={<p>{t("正在整理錯題…", "Loading your book…")}</p>}
                  >
                    <MyMistakes
                      key={me.id}
                      previewBook={snapshot?.previewBook}
                    />
                  </Suspense>
                )}
                {view === "garden" && me && !teacher && data.learningHome && (
                  <Suspense
                    fallback={<p>{t("正在打開花園…", "Opening garden…")}</p>}
                  >
                    <PetGarden key={me.id} />
                  </Suspense>
                )}
                {view === "wishlist" && me && !teacher && data.learningHome && (
                  <WishlistPage />
                )}
                {view === "study" && me && !teacher && data.selfStudy && (
                  <SelfStudy
                    key={me.id}
                    studentId={me.id}
                    initialExercise={initialExercise}
                    onLaunched={() => setInitialExercise(undefined)}
                    summary={data.selfStudy}
                    lang={lang}
                    busy={busy}
                    action={action}
                  />
                )}
                {view === "messages" && snapshot && (
                  <section className="panel">
                    {t("未讀訊息", "Unread messages")} ·{" "}
                    {data.messageBox?.unreadCount ?? 0}
                    <p>
                      {t(
                        "預覽期間不會開啟私人對話或將訊息標記為已讀。",
                        "Private conversations stay closed and messages remain unread in preview.",
                      )}
                    </p>
                  </section>
                )}
                {view === "messages" && data.user && !snapshot && (
                  <MessageBox
                    key={data.user.id}
                    summary={data.messageBox ?? { unreadCount: 0, threads: [] }}
                    viewerId={data.user.id}
                    teacher={teacher}
                    lang={lang}
                    onSummary={updateMessageSummary}
                    onExpired={refresh}
                  />
                )}
                {view === "classmates" && me && !teacher && (
                  <Classmates
                    key={me.id + me.class}
                    members={data.classmates ?? []}
                    classId={me.class}
                    meId={me.id}
                    lang={lang}
                    serverTime={data.serverTime}
                    onRefresh={refresh}
                  />
                )}
                {view === "avatar" && me && !teacher && (
                  <AvatarWardrobe
                    student={me}
                    outfits={data.outfits ?? []}
                    owned={data.ownedOutfits ?? []}
                    hairstyles={data.hairstyles ?? []}
                    ownedHairstyles={data.ownedHairstyles ?? []}
                    lang={lang}
                    busy={busy}
                    action={action}
                  />
                )}
                {view === "myqr" && me && (
                  <section className="panel personal-qr">
                    <Avatar s={me} />
                    <h2>{name(me)}</h2>
                    <p>
                      {me.class} · {t("學號", "No.")} {me.no}
                    </p>
                    <QR value={qrUrl(me)} label={name(me) + " QR"} />
                    <strong>
                      {t(
                        "讓老師掃一掃，記錄你的好表現",
                        "Let your teacher scan to celebrate your effort",
                      )}
                    </strong>
                    <p className="muted">
                      {t(
                        "QR code 只識別學生，不能登入或自行加分。",
                        "This QR identifies you. It cannot sign in or award points.",
                      )}
                    </p>
                    <button
                      className="button secondary"
                      onClick={() => setQrCards([me])}
                    >
                      <Download size={18} />
                      {t("下載 / 列印學生卡", "Download / print card")}
                    </button>
                  </section>
                )}
                {view === "gifts" && (
                  <>
                    <div className="shop-strip">
                      <span>
                        <Gift size={20} />
                        {t(
                          "努力，值得一份小獎勵",
                          "Your effort deserves a little reward",
                        )}
                      </span>
                      <strong>
                        {teacher ? (
                          t(
                            "老師預覽 · 學生可兌換",
                            "Teacher preview · Students can redeem",
                          )
                        ) : (
                          <>
                            <Star size={17} />
                            {me?.balance} {t("可用積分", "available pts")}
                          </>
                        )}
                      </strong>
                    </div>
                    <div className="gift-grid">
                      {activeGifts.map((g) => (
                        <article className="gift-card panel" key={g.id}>
                          <GiftArt g={g} />
                          {!teacher && (
                            <WishButton kind="gift" id={g.id} label={name(g)} />
                          )}
                          <div className="gift-body">
                            <div className="gift-meta">
                              <span>{t("成長獎勵", "GROWTH REWARD")}</span>
                              <span>
                                {g.stock === null ? (
                                  t("不限量", "Unlimited")
                                ) : (
                                  <>
                                    {t("庫存", "Stock")} {g.stock}
                                  </>
                                )}
                              </span>
                            </div>
                            <h2>{name(g)}</h2>
                            <p>{lang === "zh" ? g.descZh : g.descEn}</p>
                            <div className="gift-bottom">
                              <strong>
                                <Star size={17} />
                                {g.cost}
                                <small>{t("分", "pts")}</small>
                              </strong>
                              <button
                                className="button primary"
                                disabled={
                                  teacher ||
                                  !!snapshot ||
                                  (g.stock !== null && g.stock <= 0) ||
                                  (me?.balance ?? 0) < g.cost
                                }
                                onClick={() => {
                                  setRedeem(g);
                                  setWithFriend(false);
                                  setSlot("");
                                  requestId.current = null;
                                }}
                              >
                                {g.stock !== null && g.stock <= 0
                                  ? t("已換完", "Sold out")
                                  : teacher
                                    ? t("學生兌換", "Student reward")
                                    : (me?.balance ?? 0) < g.cost
                                      ? t("積分不足", "Keep earning")
                                      : t("換領禮物", "Redeem")}
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className="info-banner">
                      <CalendarDays size={20} />
                      <div>
                        <strong>
                          {t(
                            "兌換時，一併選擇領取時間",
                            "Choose a pickup time when you redeem",
                          )}
                        </strong>
                        <p>
                          {t(
                            "星期一至五 12:30、15:30、16:00 · 每時段 3 個名額 · 學校獎勵站（測試）",
                            "Weekdays at 12:30, 15:30, 16:00 · 3 places per slot · School reward desk (test)",
                          )}
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {view === "bookings" && (
                  <>
                    <div className="shop-strip">
                      <span>
                        <Clock size={20} />
                        {t("待領取", "Upcoming pickups")}{" "}
                        <strong>{pending}</strong>
                      </span>
                      <span className="muted">
                        {t(
                          "學校獎勵站（測試） · 香港時間",
                          "School reward desk (test) · Hong Kong time",
                        )}
                      </span>
                    </div>
                    <div className="booking-grid">
                      {data.redemptions.map((r) => {
                        const g = data.gifts.find((g) => g.id === r.gift_id)!,
                          s = data.students.find((s) => s.id === r.student_id)!;
                        return (
                          <article className="panel booking-card" key={r.id}>
                            <div className="booking-top">
                              <span className={"stat-icon " + g.color}>
                                <Gift />
                              </span>
                              <span className={"pill " + r.status}>
                                {r.status === "reserved"
                                  ? t("已預約", "Reserved")
                                  : r.status === "collected"
                                    ? t("已領取", "Collected")
                                    : t(
                                        "已取消 · 已退分",
                                        "Cancelled · Refunded",
                                      )}
                              </span>
                            </div>
                            <h2>{name(g)}</h2>
                            <p>
                              {name(s)} · {r.cost} {t("分", "pts")}
                            </p>
                            {r.friend_count === 1 && (
                              <p className="booking-friend">
                                <Users size={15} />
                                {t(
                                  "包括多 1 位朋友",
                                  "Includes one extra friend",
                                )}
                              </p>
                            )}
                            <div className="booking-time">
                              <CalendarDays size={18} />
                              {date(r.slot)}
                            </div>
                            <small>
                              {t(
                                "學校獎勵站（測試）",
                                "School reward desk (test)",
                              )}
                            </small>
                            {r.status === "reserved" && !snapshot && (
                              <div className="booking-actions">
                                {teacher && (
                                  <button
                                    className="button primary"
                                    onClick={() =>
                                      setConfirm({
                                        action: "collect",
                                        id: r.id,
                                      })
                                    }
                                  >
                                    {t("確認已領取", "Mark collected")}
                                  </button>
                                )}
                                <button
                                  className="button secondary"
                                  onClick={() =>
                                    setConfirm({ action: "cancel", id: r.id })
                                  }
                                >
                                  {t("取消及退回積分", "Cancel & refund")}
                                </button>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                    {!data.redemptions.length && (
                      <div className="panel empty spacious">
                        <CalendarDays size={42} />
                        <h2>
                          {t(
                            "下一份期待，在禮物商店等你。",
                            "Your next little reward is waiting.",
                          )}
                        </h2>
                        <p>
                          {t(
                            "兌換後，你可以在這裡查看預約。",
                            "Your pickup bookings will appear here after redemption.",
                          )}
                        </p>
                        <button
                          className="button primary"
                          onClick={() => setView("gifts")}
                        >
                          {t("前往禮物商店", "Visit the gift shop")}
                        </button>
                      </div>
                    )}
                  </>
                )}
                {view === "history" && (
                  <section className="panel history-panel">
                    <div className="history-toolbar">
                      <div className="filter-group">
                        {teacher && (
                          <select
                            aria-label="Filter student"
                            value={filterStudent}
                            onChange={(e) => setFilterStudent(e.target.value)}
                          >
                            <option value="all">
                              {t("全部學生", "All students")}
                            </option>
                            {data.students.map((s) => (
                              <option key={s.id} value={s.id}>
                                {name(s)}
                              </option>
                            ))}
                          </select>
                        )}
                        <select
                          value={filterCategory}
                          onChange={(e) => setFilterCategory(e.target.value)}
                          aria-label="Filter category"
                        >
                          <option value="all">
                            {t("全部類別", "All categories")}
                          </option>
                          {[
                            ...categories,
                            {
                              id: "redemption",
                              zh: "禮物兌換",
                              en: "Redemption",
                            },
                            { id: "refund", zh: "退款", en: "Refund" },
                            { id: "pet", zh: "寵物花園", en: "My Pet Garden" },
                            {
                              id: "self_study",
                              zh: "自學園地",
                              en: "Self-study",
                            },
                            { id: "system", zh: "系統", en: "System" },
                            {
                              id: "avatar",
                              zh: "造型購買",
                              en: "Avatar purchases",
                            },
                          ].map((c) => (
                            <option key={c.id} value={c.id}>
                              {name(c)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className="muted">
                        {filtered.length} {t("筆紀錄", "records")}
                      </span>
                    </div>
                    {ledger(filtered)}
                  </section>
                )}
                <footer className="page-footer">
                  <span>
                    ✦{" "}
                    {t(
                      "星賞 · 讓每一份努力發光",
                      "Star Rewarding · Let every effort shine",
                    )}
                  </span>
                  <div>
                    <span>
                      <ShieldCheck size={14} />
                      {t("資料儲存於雲端", "Data saved in the cloud")}
                    </span>
                    {!snapshot && (
                      <button className="text-button" onClick={() => refresh()}>
                        <RefreshCw size={14} />
                        {t("重新整理", "Refresh")}
                      </button>
                    )}
                    {teacher && (
                      <button
                        className="text-button"
                        onClick={backup}
                        disabled={busy}
                      >
                        <Download size={14} />
                        {t("匯出備份", "Export backup")}
                      </button>
                    )}
                  </div>
                </footer>
              </>
            )}
          </main>
          <dialog
            className="learn-modal more-menu"
            ref={moreMenu}
            aria-label={t("更多功能", "More tools")}
          >
            <div className="learn-line">
              <h2>{t("更多功能", "More tools")}</h2>
              <button
                className="learn-close"
                aria-label={t("關閉", "Close")}
                onClick={() => moreMenu.current?.close()}
              >
                <CloseMenu />
              </button>
            </div>
            {nav
              .filter((n) => !primaryNav.includes(n.id))
              .map((n) => (
                <button
                  className="mission-row"
                  key={n.id}
                  onClick={() => {
                    moreMenu.current?.close();
                    navigate(n.id);
                  }}
                >
                  <n.I size={20} />
                  <span>{t(n.zh, n.en)}</span>
                  {n.id === "messages" && !!data.messageBox?.unreadCount && (
                    <b>{data.messageBox.unreadCount}</b>
                  )}
                  {n.id === "bookings" && pending > 0 && <b>{pending}</b>}
                </button>
              ))}
          </dialog>
        </div>
      </div>
      {toast && (
        <div
          className={"toast " + (toast.error ? "error" : "")}
          role={toast.error ? "alert" : "status"}
        >
          {toast.error ? <X size={20} /> : <CheckCircle2 size={20} />}
          <span>{toast.text}</span>
          <button
            className="icon-button"
            aria-label="Close"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {selected && (
        <Modal
          title={t("記錄學生表現", "Recognize a student")}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              requestId.current ??= crypto.randomUUID();
              if (
                await action({
                  action: "points",
                  studentId: selected.id,
                  delta: sign * Number(amount),
                  category,
                  reason,
                  note,
                  requestId: requestId.current,
                })
              ) {
                setSelected(null);
                requestId.current = null;
                notify(t("已儲存，積分已更新。", "Saved. Points updated."));
              }
            }}
          >
            <div className="modal-student">
              <Avatar
                s={data.students.find((s) => s.id === selected.id) ?? selected}
              />
              <div>
                <strong>{name(selected)}</strong>
                <small>
                  {selected.class} · {selected.no}
                </small>
              </div>
              <span>
                <Star size={16} />
                {data.students.find((s) => s.id === selected.id)?.balance}{" "}
                {t("分", "pts")}
              </span>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={sign === 1 ? "selected" : ""}
                onClick={() => changeCategory(category, 1)}
              >
                <Plus size={18} />
                {t("獎勵加分", "Award points")}
              </button>
              <button
                type="button"
                className={sign === -1 ? "selected deduct" : ""}
                onClick={() => changeCategory(category, -1)}
              >
                <Minus size={18} />
                {t("提醒減分", "Deduct points")}
              </button>
            </div>
            <fieldset>
              <legend>{t("表現類別", "Category")}</legend>
              <div className="category-buttons">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={category === c.id ? "chosen" : ""}
                    onClick={() => changeCategory(c.id)}
                  >
                    {name(c)}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="field-label" htmlFor="reason">
              {t("原因", "Reason")}
            </label>
            <select
              id="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                requestId.current = null;
              }}
            >
              {reasons
                .filter((r) => r.category === category && r.sign === sign)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {name(r)}
                  </option>
                ))}
            </select>
            <label className="field-label" htmlFor="amount">
              {t("分數（1–1,000）", "Points (1–1,000)")}
            </label>
            <div className={"amount-field " + (sign === -1 ? "deduct" : "")}>
              <span>{sign === 1 ? "+" : "−"}</span>
              <input
                id="amount"
                type="number"
                inputMode="numeric"
                min="1"
                max="1000"
                step="1"
                required
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  requestId.current = null;
                }}
              />
              <span>{t("分", "pts")}</span>
            </div>
            <div className="preset-points">
              {[1, 5, 10, 20].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => {
                    setAmount(String(n));
                    requestId.current = null;
                  }}
                >
                  {sign === 1 ? "+" : "−"}
                  {n}
                </button>
              ))}
            </div>
            <label className="field-label" htmlFor="note">
              {t("備註（選填）", "Note (optional)")}
            </label>
            <textarea
              id="note"
              maxLength={200}
              rows={2}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                requestId.current = null;
              }}
              placeholder={t(
                "記下一個成長時刻…",
                "A little detail about this moment…",
              )}
            />
            <div className="modal-summary">
              {t("更新後積分", "Balance after update")}
              <strong>
                {(data.students.find((s) => s.id === selected.id)?.balance ??
                  0) +
                  sign * (Number(amount) || 0)}{" "}
                {t("分", "pts")}
              </strong>
            </div>
            <button
              disabled={
                busy ||
                !Number.isInteger(Number(amount)) ||
                Number(amount) < 1 ||
                Number(amount) > 1000
              }
              className={"button full " + (sign === 1 ? "primary" : "danger")}
            >
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Check size={18} />
              )}{" "}
              {t("確認並儲存", "Confirm & save")}
            </button>
          </form>
        </Modal>
      )}
      {teacher && batch && (
        <Suspense fallback={null}>
          <TeacherBatch
            students={data.students}
            initialClass={view === "students" ? filterClass : "all"}
            initialQuery={view === "students" ? query : ""}
            t={t}
            busy={busy}
            close={() => setBatch(false)}
            submit={async (body, count) => {
              if (!(await action(body))) return false;
              setBatch(false);
              notify(
                t(
                  "已更新 " + count + " 位學生的積分。",
                  "Updated points for " + count + " students.",
                ),
              );
              return true;
            }}
          />
        </Suspense>
      )}
      {teacher && pinStudent && (
        <Modal
          title={t("重設學生 PIN", "Reset student PIN")}
          onClose={() => {
            setPinStudent(null);
            setIssuedPin("");
          }}
        >
          <p>
            {name(pinStudent)} · {pinStudent.class} · {pinStudent.no}
          </p>
          {issuedPin ? (
            <>
              <p>
                {t(
                  "新 PIN 只會在這裏顯示一次，請私下交給學生。",
                  "This new PIN is displayed once. Give it privately to the student.",
                )}
              </p>
              <output className="issued-pin">{issuedPin}</output>
              <p>
                {t(
                  "舊 PIN 和此學生已登入的裝置已失效。請同步更新老師保存的 PIN 名冊。",
                  "The old PIN and student sessions are revoked. Update your saved PIN register.",
                )}
              </p>
            </>
          ) : (
            <>
              <p>
                {t(
                  "重設後會產生新的 6 位 PIN，並登出此學生的所有裝置。",
                  "Generate a new 6-digit PIN and sign this student out on all devices.",
                )}
              </p>
              <button
                className="button primary"
                disabled={busy}
                onClick={async () => {
                  const result = await action({
                    action: "pin_reset",
                    studentId: pinStudent.id,
                  });
                  if (result && typeof result.issuedPin === "string")
                    setIssuedPin(result.issuedPin);
                }}
              >
                {t("產生新 PIN", "Generate new PIN")}
              </button>
            </>
          )}
        </Modal>
      )}
      {qrCards && (
        <Modal
          title={t("學生個人 QR code", "Personal student QR cards")}
          wide
          onClose={() => setQrCards(null)}
        >
          <div className="print-cards">
            {qrCards.map((s) => (
              <article className="print-card" key={s.id}>
                <span className="print-brand">✦ 星賞 STAR REWARDING</span>
                <Avatar s={s} />
                <h2>{name(s)}</h2>
                <p>
                  {s.class} · {s.no}
                </p>
                <QR value={qrUrl(s)} label={name(s) + " QR code"} />
                <strong>
                  {t("老師掃碼，記錄成長", "Scan to recognize growth")}
                </strong>
                <code>{s.token}</code>
                <button
                  className="button secondary no-print"
                  onClick={async () => {
                    const q = await import("qrcode");
                    download(
                      await q.toString(qrUrl(s), {
                        type: "svg",
                        margin: 4,
                        width: 600,
                      }),
                      s.id + "-qr.svg",
                      "image/svg+xml",
                    );
                  }}
                >
                  <Download size={16} />
                  {t("下載 QR code", "Download QR")}
                </button>
              </article>
            ))}
          </div>
          <div className="modal-bottom no-print">
            <p>
              {t(
                "學生與老師均需 PIN 登入；只有老師可以加減分。",
                "Students and teachers need a PIN. Only signed-in teachers can adjust points.",
              )}
            </p>
            <button className="button primary" onClick={() => window.print()}>
              <Download size={18} />
              {t("列印 / 儲存學生卡", "Print / save cards")}
            </button>
          </div>
        </Modal>
      )}
      {redeem && (
        <Modal
          title={t("兌換小獎勵", "Redeem a little reward")}
          onClose={() => {
            if (!busy) setRedeem(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              requestId.current ??= crypto.randomUUID();
              if (
                await action({
                  action: "redeem",
                  giftId: redeem.id,
                  friendCount: withFriend ? 1 : 0,
                  slot,
                  requestId: requestId.current,
                })
              ) {
                setRedeem(null);
                setView("bookings");
                notify(
                  t(
                    "兌換成功！領取時間已預約。",
                    "Redeemed! Your pickup time is reserved.",
                  ),
                );
              }
            }}
          >
            <div className="redeem-preview">
              <GiftArt g={redeem} />
              <div>
                <h2>{name(redeem)}</h2>
                <strong>
                  <Star size={17} />
                  {redemptionCost} {t("分", "pts")}
                </strong>
              </div>
            </div>
            {(redeem.friendCost ?? 0) > 0 && (
              <label className="friend-option">
                <input
                  type="checkbox"
                  checked={withFriend}
                  disabled={busy}
                  onChange={(e) => {
                    setWithFriend(e.target.checked);
                    requestId.current = null;
                  }}
                />
                <span>
                  <strong>
                    {t("帶多 1 位朋友", "Bring one extra friend")}
                  </strong>
                  <small>
                    {t(
                      `另加 ${redeem.friendCost} 分，合共 ${redeem.cost + (redeem.friendCost ?? 0)} 分，由你的帳戶扣除。`,
                      `Add ${redeem.friendCost} points: ${redeem.cost + (redeem.friendCost ?? 0)} points in total, paid from your account.`,
                    )}
                  </small>
                </span>
              </label>
            )}
            <label className="field-label" htmlFor="pickup">
              {t("選擇領取時間（香港時間）", "Choose pickup time (Hong Kong)")}
            </label>
            <select
              id="pickup"
              required
              value={slot}
              onChange={(e) => {
                setSlot(e.target.value);
                requestId.current = null;
              }}
            >
              <option value="">{t("請選擇時段", "Select a time")}</option>
              {data.slots.map((s) => (
                <option disabled={!s.remaining} key={s.slot} value={s.slot}>
                  {date(s.slot)} · {s.remaining} {t("個名額", "places")}
                </option>
              ))}
            </select>
            <p className="pickup-note">
              <CalendarDays size={17} />
              {t("學校獎勵站（測試）", "School reward desk (test)")}
            </p>
            <div className="modal-summary">
              {t("兌換後積分", "Balance after redemption")}
              <strong>
                {(me?.balance ?? 0) - redemptionCost} {t("分", "pts")}
              </strong>
            </div>
            <p className="muted modal-copy">
              {t(
                "確認後會扣除顯示的總分並預約領取；未領取前取消可全數退回積分。",
                "Confirmation deducts the displayed total and books pickup. Cancel before collection for a full points refund.",
              )}
            </p>
            {(me?.balance ?? 0) < redemptionCost && (
              <p className="form-error" role="alert">
                {t(
                  "積分不足，請選擇其他兌換選項。",
                  "Not enough points for this option.",
                )}
              </p>
            )}
            <button
              className="button primary full"
              disabled={busy || !slot || (me?.balance ?? 0) < redemptionCost}
            >
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Gift size={18} />
              )}{" "}
              {t("確認兌換及預約", "Confirm redemption & booking")} ·{" "}
              {redemptionCost} {t("分", "pts")}
            </button>
          </form>
        </Modal>
      )}
      {confirm && (
        <Modal
          title={
            confirm.action === "cancel"
              ? t("取消預約？", "Cancel booking?")
              : t("確認禮物已領取？", "Confirm collection?")
          }
          onClose={() => {
            if (!busy) setConfirm(null);
          }}
        >
          <p className="modal-copy">
            {confirm.action === "cancel"
              ? t(
                  "取消後，已扣積分會即時全數退回，包括朋友加購分數。",
                  "All points will be refunded immediately, including any extra friend cost.",
                )
              : t(
                  "確認後會標記為已領取，此預約不能再取消退款。",
                  "This marks the gift as collected and prevents cancellation or refund.",
                )}
          </p>
          <button
            className="button primary full"
            disabled={busy}
            onClick={async () => {
              if (await action(confirm)) {
                setConfirm(null);
                notify(t("預約已更新。", "Booking updated."));
              }
            }}
          >
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <Check size={18} />
            )}{" "}
            {t("確認", "Confirm")}
          </button>
        </Modal>
      )}
    </LearningContext.Provider>
  );
}
function Scanner({
  t,
  onResult,
}: {
  t: Translate;
  onResult: (value: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    control = useRef<{ stop: () => void } | null>(null),
    generation = useRef(0);
  const [active, setActive] = useState(false),
    [starting, setStarting] = useState(false),
    [message, setMessage] = useState(""),
    [reading, setReading] = useState(false);
  function stop() {
    generation.current++;
    control.current?.stop();
    control.current = null;
    setActive(false);
    setStarting(false);
  }
  useEffect(
    () => () => {
      generation.current++;
      control.current?.stop();
    },
    [],
  );
  async function start() {
    setActive(true);
    setStarting(true);
    setMessage("");
    const gen = ++generation.current;
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (gen !== generation.current) return;
      const controls = await new BrowserQRCodeReader().decodeFromVideoDevice(
        undefined,
        video.current!,
        (result, _err, c) => {
          if (result && gen === generation.current) {
            c.stop();
            stop();
            onResult(result.getText());
          }
        },
      );
      if (gen !== generation.current) controls.stop();
      else {
        control.current = controls;
        setStarting(false);
      }
    } catch {
      if (gen === generation.current) {
        stop();
        setMessage(
          t(
            "無法開啟相機。請檢查權限，或上傳 QR code 圖片。",
            "Unable to open camera. Check permission or upload a QR image.",
          ),
        );
      }
    }
  }
  async function upload(file: File | undefined) {
    if (!file) return;
    stop();
    setMessage("");
    setReading(true);
    const url = URL.createObjectURL(file);
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      onResult(
        (await new BrowserQRCodeReader().decodeFromImageUrl(url)).getText(),
      );
    } catch {
      setMessage(
        t(
          "未能讀取 QR code，請使用清晰正面圖片。",
          "No QR code found. Try a clear, front-facing image.",
        ),
      );
    } finally {
      URL.revokeObjectURL(url);
      setReading(false);
    }
  }
  return (
    <>
      <div className={"camera-box " + (active ? "camera-active" : "")}>
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          hidden={!active}
          aria-label="QR scanner camera"
        />
        {!active && (
          <div className="camera-placeholder">
            <div className="scan-reticle">
              <QrCode size={78} strokeWidth={1.2} />
            </div>
            <h2>{t("對準學生的 QR code", "Scan a student QR code")}</h2>
            <p>
              {t(
                "即時識別，隨時給予鼓勵",
                "A quick scan. A little encouragement.",
              )}
            </p>
          </div>
        )}
        {active && (
          <span className="camera-label">
            {starting
              ? t("正在開啟相機…", "Starting camera…")
              : t("請對準 QR code", "Point at a QR code")}
          </span>
        )}
      </div>
      <div className="camera-actions">
        <button
          className="button primary"
          disabled={reading}
          onClick={active ? stop : start}
        >
          {starting ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <Camera size={18} />
          )}{" "}
          {active
            ? t("停止掃描", "Stop scanning")
            : t("開啟相機", "Start camera")}
        </button>
        <label className="button secondary file-label">
          <Upload size={18} />
          {reading
            ? t("讀取中…", "Reading…")
            : t("上傳 QR 圖片", "Upload QR image")}
          <input
            type="file"
            accept="image/*"
            disabled={reading}
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}
    </>
  );
}
