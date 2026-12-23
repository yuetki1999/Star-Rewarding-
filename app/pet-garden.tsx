import { useState, useEffect, useRef } from "react";
import {
  PawPrint,
  Pencil,
  Star,
  Heart,
  ShieldCheck,
  LockKeyhole,
} from "lucide-react";
import { useLearning, WishButton, type Translator } from "./learning-context";
import {
  pets,
  product,
  petName,
  speciesName,
  activityFor,
  type Activity,
  type Pet,
  type Product,
  type Need,
  type Garden,
} from "./pet-data";
import "./pet-garden.css";
import { PetArt, Room, type Mood } from "./pet-art";
import PetActivity from "./pet-activity";

const hour = 3600000;
const needs: Need[] = ["food", "water", "play"];
const icons = { food: "🍽️", water: "💧", play: "🎾" };
const devices = { food: "feeder", water: "fountain", play: "launcher" };
function timeLeft(ms: number, t: Translator) {
  if (ms <= 0) return t("需要補充", "Due now");
  const h = Math.ceil(ms / hour);
  if (ms < hour) {
    const mins = Math.ceil(ms / 60000);
    return mins + t(" 分鐘", " min");
  }
  if (h < 24) return h + t(" 小時", " h");
  return (
    Math.floor(h / 24) +
    t(" 天", " d") +
    (h % 24 ? " " + (h % 24) + t(" 小時", " h") : "")
  );
}
function mood(p: Pet, g: Garden): Mood {
  const now = Date.parse(g.now);
  if (g.fight.includes(p.species) || Date.parse(p.angry_until ?? "") > now)
    return "angry";
  if (p.sick) return "sick";
  if (p.joy < 40 || Math.min(Date.parse(p.food), Date.parse(p.water)) <= now)
    return "sad";
  if (p.joy < 65 || Date.parse(p.play) <= now) return "bored";
  return "happy";
}
function speak(p: Pet, g: Garden, t: Translator) {
  const now = Date.parse(g.now);
  if (g.fight.includes(p.species))
    return t("我們吵架了，請幫幫忙！", "We had a fight. Can you help?");
  if (Date.parse(p.angry_until ?? "") > now)
    return t("這樣會痛！請溫柔地摸摸我。", "Ouch! Please be gentle with me.");
  if (p.sick)
    return t(
      "我不舒服，請幫我買藥。",
      "I feel unwell. Please get me some medicine.",
    );
  if (Date.parse(p.water) <= now)
    return t("我口渴了，想喝水。", "I'm thirsty. Can I have some water?");
  if (Date.parse(p.food) <= now)
    return t(
      "肚子咕嚕咕嚕，想吃點東西！",
      "My tummy is rumbling. Can I have some food?",
    );
  if (Date.parse(p.play) <= now || mood(p, g) === "bored")
    return t("有點悶，陪我跑跑跳跳吧！", "I'm bored. Shall we jump together?");
  if (mood(p, g) === "sad")
    return t("有點難過，陪我聊聊天好嗎？", "I'm sad. Can we talk?");
  if (p.returned_at)
    return t(
      "你完成了十份練習，我回家了！",
      "You finished ten exercises. I'm home!",
    );
  return t("今天又見到你，真開心！", "I'm so happy to see you!");
}
function effect(x: Product, t: Translator) {
  if (x.need === "health") return t("立即康復", "Get well now");
  const benefit =
    x.need === "food"
      ? t("飽足", "Food")
      : x.need === "play"
        ? t("玩耍", "Play")
        : t("飲水", "Water");
  return (
    benefit +
    " +" +
    timeLeft(x.hours * hour, t) +
    " · " +
    t("快樂", "Joy") +
    " +" +
    x.joy +
    "%"
  );
}
type Prompt = {
  op: "buy" | "adopt" | "name" | "hit" | "talk";
  species: string;
  item?: Product;
  requestId: string;
};
const moves = [
  ["water", "💧", "添水", "Water"],
  ["pat", "🫳", "摸摸", "Pat"],
  ["talk", "💬", "聊天", "Talk"],
  ["jump", "🐾", "跳一跳", "Jump"],
  ["run", "🎾", "追球跑", "Fetch"],
] as const;

export default function PetGarden() {
  const { t, home, preview, busy, balance, navigate, action } = useLearning();
  const [selected, setSelected] = useState(home.pet);
  const [activity, setActivity] = useState<Activity>();
  const [motion, setMotion] = useState(""),
    [reply, setReply] = useState("");
  const [prompt, setPrompt] = useState<Prompt>(),
    [text, setText] = useState(""),
    [retry, setRetry] = useState(false);
  const [shelf, setShelf] = useState("food");
  const dialog = useRef<HTMLDialogElement>(null),
    sending = useRef(false);
  const store = useRef<HTMLElement>(null);
  const g = home.garden;
  useEffect(() => {
    const d = dialog.current;
    if (prompt) d?.showModal();
    return () => d?.close();
  }, [prompt]);
  useEffect(() => {
    if (!motion) return;
    const id = setTimeout(() => {
      setMotion("");
      setReply("");
    }, 3600);
    return () => clearTimeout(id);
  }, [motion, reply]);
  if (!g)
    return (
      <section className="panel">
        {t(
          "未能載入寵物花園，請重新整理。",
          "Please refresh to load your garden.",
        )}
      </section>
    );
  const now = Date.parse(g.now);
  const away = g.pets.filter((p) => p.left_at);
  const here = g.pets.filter((p) => !p.left_at);
  const fighting = g.fight.length === 2;
  const pet = here.find((p) => p.species === selected) ?? here[0];
  const current = pet?.species;
  const name = pet ? petName(pet, t) : "";
  const pending = prompt && here.find((p) => p.species === prompt.species);
  const playing = activity && here.find((p) => p.species === activity.species);
  const medicine = g.shop.find((x) => x.id === "medicine")!;
  const price =
    prompt?.op === "adopt"
      ? home.petGoals[prompt.species]
      : (prompt?.item?.cost ?? 0);
  const toPoints = (v: number) => v + t(" 分", " pts");
  const dueLabels = {
    food: t("食物", "Food"),
    water: t("飲水", "Water"),
    play: t("玩耍", "Play"),
  };
  const moods = {
    happy: t("開心", "Happy"),
    angry: t("生氣", "Angry"),
    bored: t("沉悶", "Bored"),
    sad: t("傷心", "Sad"),
    sick: t("生病", "Sick"),
  };
  const adoption = Object.keys(pets).filter((k) => !home.ownedPets.includes(k));
  const open = (op: Prompt["op"], species: string, item?: Product) => {
    setText(op === "name" ? pet.nickname : "");
    setRetry(false);
    setPrompt({ op, species, item, requestId: crypto.randomUUID() });
  };
  async function care(op: string, species = current) {
    if (busy || sending.current || preview) return;
    sending.current = true;
    try {
      const result = await action({
        action: "garden",
        species,
        op,
        ...(op === "name" ? { name: text.trim() } : {}),
        ...(price
          ? {
              cost: price,
              requestId: prompt?.requestId,
              itemId: prompt?.item?.id,
            }
          : {}),
      });
      if (!result) {
        if (prompt) setRetry(true);
        return;
      }
      if (op === "adopt" || op === "select") setSelected(species);
      const lines: Record<string, string> = {
        pat: t("好舒服，謝謝你！", "That feels nice!"),
        talk:
          text === "play"
            ? t("好呀，來跑一圈！", "Yes, let's go for a run!")
            : text === "hello"
              ? t(
                  "你好！今天在學校學了甚麼？",
                  "Hello! What did you learn today?",
                )
              : t("我也很喜歡你！", "I love you too!"),
        sorry: t(
          "謝謝你道歉，請好好愛護我。",
          "Thanks for saying sorry. Please take care of me.",
        ),
        peace: t("我們和好了！", "We're friends again!"),
        jump: t("一、二、三，跳！", "One, two, three, jump!"),
        adopt: t("新家真漂亮！", "I love my new home!"),
        name: t("我喜歡這個名字！", "I love my new name!"),
      };
      const scene = activityFor(op, species, prompt?.item);
      setPrompt(undefined);
      setActivity(scene);
      setReply(scene ? "" : (lines[op] ?? ""));
      setMotion(scene || op === "select" ? "" : op);
      if (op === "adopt") window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      sending.current = false;
    }
  }
  function choose(k: string) {
    setSelected(k);
    setMotion("");
    setReply("");
    if (!preview && k !== home.pet) void care("select", k);
  }
  return (
    <div className="pet-garden">
      <div className="pet-line">
        <strong>
          <PawPrint size={18} />{" "}
          {home.ownedPets.length
            ? t("我的小夥伴", "My pets") + " · Lv. " + (home.days + 1)
            : t("領養中心", "Adoption centre")}
        </strong>
        <b className="pet-bank">
          <Star size={17} fill="#ffcf54" />
          {toPoints(balance)}
        </b>
      </div>
      {away.map((p) => (
        <article className="pet-notice" key={p.species}>
          <div>
            <strong>
              {pets[p.species][0]} {petName(p, t)} ·{" "}
              {p.escapes === 3
                ? t("已由愛護動物機構接走", "In the care of animal welfare")
                : t(
                    "第 " + p.escapes + " 次離家",
                    "Away from home · " + p.escapes + "/3",
                  )}
            </strong>
            {p.escapes === 3 ? (
              <p>
                {t(
                  "牠已第三次離家。如想再養寵物，請重新用積分領養。",
                  "This was the third departure. Spend points to adopt again.",
                )}
              </p>
            ) : (
              <>
                <p>
                  {t(
                    "離家後完成 10 份自學練習，牠就會回家。",
                    "Finish 10 self-study exercises after the departure to bring your pet home.",
                  )}{" "}
                  {p.progress}/10
                </p>
                <progress value={p.progress} max={10} />
              </>
            )}
          </div>
          {p.escapes < 3 && (
            <button
              className="button primary"
              onClick={() => navigate("study")}
            >
              {t("去做練習", "Go to study")}
            </button>
          )}
        </article>
      ))}
      {!home.ownedPets.length && (
        <div className="pet-lock">
          <LockKeyhole />
          <div>
            <strong>
              {t("領養第一隻寵物，開啟花園", "Adopt a pet to open your garden")}
            </strong>
            <p>
              {t(
                "每隻寵物都有自己的需要。請每天來探望牠！",
                "Each pet has its own needs. Come back every day to check in!",
              )}
            </p>
          </div>
        </div>
      )}
      {!here.length && home.ownedPets.length > 0 && !away.length && (
        <p>
          {t(
            "已領養的寵物會在學生下次登入時入住。",
            "Adopted pets will move in on the student's next sign-in.",
          )}
        </p>
      )}
      {pet && (
        <>
          <section className="pet-house">
            <div className="pet-stage">
              <Room />
              {here.map((p, i) => {
                const pos = g.fight.indexOf(p.species),
                  active = p.species === current;
                const canMedicate =
                  active && !preview && p.sick && balance >= medicine.cost;
                const canPat = active && !preview && !p.sick && pos === -1;
                const x =
                  pos !== -1
                    ? 50 + (pos === 0 ? -10 : 10)
                    : fighting
                      ? here
                          .filter((a) => !g.fight.includes(a.species))
                          .indexOf(p) === 0
                        ? 12
                        : 88
                      : 50 +
                        (i - (here.length - 1) / 2) *
                          (here.length === 2 ? 34 : 23);
                return (
                  <button
                    key={p.species}
                    className={
                      "pet-actor " +
                      (pos !== -1
                        ? "pet-fighting"
                        : active && motion
                          ? "pet-" + motion
                          : "")
                    }
                    disabled={busy && !preview}
                    title={
                      canMedicate
                        ? t("買藥餵牠", "Buy medicine")
                        : canPat
                          ? t("摸摸牠", "Pat your pet")
                          : t("選取寵物", "Select pet")
                    }
                    onClick={() => {
                      if (canMedicate) {
                        open("buy", p.species, medicine);
                      } else if (canPat) {
                        void care("pat", p.species);
                      } else choose(p.species);
                    }}
                    style={{ left: x + "%", animationDelay: -(i * 0.5) + "s" }}
                    aria-pressed={active}
                  >
                    <span className="pet-motion">
                      <PetArt
                        species={p.species}
                        mood={p.sick ? "sick" : mood(p, g)}
                        delighted={active && motion === "pat"}
                      />
                      {active && ["pat", "sorry", "talk"].includes(motion) && (
                        <i>💗</i>
                      )}
                    </span>
                    <span className="pet-label">
                      {p.sick ? "🤒 " : ""}
                      {petName(p, t)}
                    </span>
                  </button>
                );
              })}
              {fighting && <span className="pet-spark">💢</span>}
            </div>
            {fighting && (
              <div className="pet-notice">
                <strong>
                  {g.fight
                    .map((k) => petName(here.find((p) => p.species === k)!, t))
                    .join(t(" 和 ", " and "))}
                  {t("在打架！", " are fighting!")}
                </strong>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void care("peace")}
                >
                  <ShieldCheck size={17} />
                  {t("分開牠們", "Separate them")}
                </button>
              </div>
            )}
            <div className="pet-care">
              <div className="pet-line">
                <strong>
                  {name}
                  <button
                    className="pet-rename"
                    disabled={busy}
                    onClick={() => open("name", current)}
                  >
                    <Pencil size={14} />
                    {t("改名", "Rename")}
                  </button>
                </strong>
                <span>
                  {moods[mood(pet, g)]} · {t("離家", "Departures")}{" "}
                  {pet.escapes}/3
                </span>
              </div>
              <p className="pet-speech" role="status">
                {reply || speak(pet, g, t)}
              </p>
              <div className="pet-stats">
                {needs.map((n) => {
                  const remaining = Date.parse(pet[n]) - now,
                    device = Date.parse(pet.devices[n] ?? "") - now;
                  return (
                    <div
                      key={n}
                      className={remaining <= 0 ? "pet-overdue" : ""}
                    >
                      <span>
                        {icons[n]} {dueLabels[n]}
                      </span>
                      <b>{timeLeft(remaining, t)}</b>
                      {device > 0 && (
                        <small>
                          {product(devices[n])[0]} {t("自動", "Auto")} ·{" "}
                          {timeLeft(device, t)}
                        </small>
                      )}
                    </div>
                  );
                })}
                <div>
                  <span>💗 {t("快樂", "Joy")}</span>
                  <b>{pet.joy}%</b>
                  <progress max={100} value={pet.joy} />
                </div>
              </div>
              {pet.sick && (
                <div className="pet-notice">
                  <span>
                    {t(
                      "我生病了，請買藥餵我，也可以摸摸我。",
                      "I feel sick. Please give me medicine and a gentle pat.",
                    )}
                  </span>
                  <button
                    className="button primary"
                    disabled={busy || balance < medicine.cost}
                    onClick={() => open("buy", current, medicine)}
                  >
                    💊 {t("買藥", "Medicine")} · {toPoints(medicine.cost)}
                  </button>
                  {balance < medicine.cost && (
                    <button
                      className="text-button"
                      onClick={() => navigate("study")}
                    >
                      {t("做練習賺分", "Earn points")}
                    </button>
                  )}
                </div>
              )}
              <div className="pet-actions">
                <button
                  onClick={() => {
                    setShelf("food");
                    store.current?.scrollIntoView({ block: "center" });
                  }}
                >
                  🍽️ {t("餵食", "Feed")}
                </button>
                {moves.map(([op, icon, zh, en]) => (
                  <button
                    key={op}
                    disabled={busy}
                    onClick={() =>
                      op === "talk" ? open("talk", current) : void care(op)
                    }
                  >
                    {icon} {t(zh, en)}
                  </button>
                ))}
                {here.length >= 2 && (
                  <button
                    disabled={busy || fighting}
                    onClick={() => void care("together")}
                  >
                    🎾 {t("一起玩", "Play together")}
                  </button>
                )}
                {Date.parse(pet.angry_until ?? "") > now ? (
                  <button disabled={busy} onClick={() => void care("sorry")}>
                    ❤️‍🩹 {t("向牠道歉", "Say sorry")}
                  </button>
                ) : (
                  <button
                    className="pet-warning"
                    disabled={busy}
                    onClick={() => open("hit", current)}
                  >
                    {t("打牠", "Hit")}
                  </button>
                )}
              </div>
            </div>
          </section>
          <section className="panel pet-store" ref={store}>
            <h2>
              {t("寵物小店", "Pet shop")} · {name}
            </h2>
            <p>
              {t(
                "買給目前選擇的寵物，立即使用。時間會累加，快樂最高 100%。",
                "Purchases take effect immediately for the selected pet. Time adds up and joy stops at 100%.",
              )}
            </p>
            <div className="pet-tabs">
              {[
                ["food", "食物", "Food"],
                ["play", "玩具", "Toys"],
                ["auto", "自動工具", "Auto care"],
              ].map(([id, zh, en]) => (
                <button
                  key={id}
                  aria-pressed={id === shelf}
                  onClick={() => setShelf(id)}
                >
                  {t(zh, en)}
                </button>
              ))}
            </div>
            <div className="pet-products">
              {g.shop
                .filter((x) =>
                  x.automatic ? shelf === "auto" : shelf === x.need,
                )
                .map((x) => {
                  const [icon, zh, en] = product(x.id);
                  return (
                    <article key={x.id}>
                      <span aria-hidden="true">{icon}</span>
                      <h3>{t(zh, en)}</h3>
                      <small>{effect(x, t)}</small>
                      <button
                        className="button secondary"
                        disabled={busy || balance < x.cost}
                        onClick={() => open("buy", current, x)}
                      >
                        {toPoints(x.cost)} ·{" "}
                        {balance < x.cost
                          ? t("積分不足", "Save up")
                          : t("購買", "Buy")}
                      </button>
                    </article>
                  );
                })}
            </div>
          </section>
        </>
      )}
      {adoption.length > 0 && (
        <section className="panel">
          <h2>{t("帶我回家", "Take me home")}</h2>
          <div className="pet-products pet-adopt">
            {adoption.map((k) => {
              const cost = home.petGoals[k],
                label = speciesName(k, t);
              return (
                <article key={k}>
                  <WishButton kind="pet" id={k} label={label} />
                  <PetArt species={k} />
                  <h3>{label}</h3>
                  <small>{toPoints(cost)}</small>
                  <button
                    className="button primary"
                    disabled={busy || balance < cost}
                    onClick={() => open("adopt", k)}
                  >
                    {balance < cost
                      ? t(
                          "還差 " + (cost - balance) + " 分",
                          cost - balance + " more pts",
                        )
                      : t("領養", "Adopt")}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
      <details className="panel pet-guide">
        <summary>
          {t("照顧小貼士和回家規則", "Care and homecoming guide")}
        </summary>
        <p>
          {t(
            "每種寵物可領養一隻。新夥伴有 24 小時食物、飲水和玩耍時間。添水免費，可補至 24 小時。跑跳或一起玩可補至 12 小時，快樂增加 10%。",
            "Adopt one of each species. Each starts with 24 hours of food, water and play. Free water tops up to 24 hours. Running, jumping and group play top up play to 12 hours and add 10% joy.",
          )}
        </p>
        <p>
          {t(
            "摸摸增加 5% 快樂，聊天增加 8%。打牠會令牠生氣一小時，快樂減少 30%。記得向牠道歉。",
            "Pats add 5% joy and chats add 8%. Hitting costs 30% joy and makes your pet angry for an hour. Remember to apologise.",
          )}
        </p>
        <p>
          {t(
            "缺糧或缺水滿 24 小時會生病。花 3 分買藥後會立即康復，記得補充食物和水。",
            "After 24 hours without food or water, pets get sick. Medicine costs 3 points and works immediately. Refill food and water too.",
          )}
        </p>
        <p>
          {t(
            "食物、飲水或玩耍任何一項用完超過 3 天，寵物會離家。離家後完成並提交 10 份自學練習即可接牠回家，完成動詞對對碰也計算在內。第三次離家會由愛護動物機構接走，需要重新領養。",
            "If food, water or play runs out for over three days, your pet leaves. Submit 10 self-study exercises after it leaves to bring it home. Completed Verb Match runs count too. On the third departure, animal welfare takes over and you need to adopt again.",
          )}
        </p>
      </details>
      {activity && playing && !preview && (
        <PetActivity
          activity={activity}
          pet={playing}
          here={here}
          close={() => {
            setActivity(undefined);
            setMotion("");
            setReply("");
            document
              .querySelector(".pet-stage")
              ?.scrollIntoView({ block: "center" });
          }}
        />
      )}
      {prompt && (
        <dialog
          ref={dialog}
          className="pet-dialog"
          aria-labelledby="pet-confirm"
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) setPrompt(undefined);
          }}
        >
          <PetArt
            species={prompt.species}
            mood={
              prompt.op === "hit" ? "sad" : pending?.sick ? "sick" : "happy"
            }
          />
          <h2 id="pet-confirm">
            {pending ? petName(pending, t) : speciesName(prompt.species, t)}
          </h2>
          {prompt.op === "name" ? (
            <input
              value={text}
              placeholder={t(
                "新名字（最多 16 個字）",
                "New name, up to 16 characters",
              )}
              aria-label={t("新名字", "New name")}
              maxLength={16}
              onChange={(e) => setText(e.target.value)}
            />
          ) : prompt.op === "talk" ? (
            <div className="pet-talk">
              {[
                ["hello", "你好呀！", "Hello!"],
                ["play", "我們一起玩好嗎？", "Shall we play?"],
                ["love", "我很喜歡你！", "I love you!"],
              ].map(([id, zh, en]) => (
                <button
                  key={id}
                  aria-pressed={text === id}
                  onClick={() => setText(id)}
                >
                  {t(zh, en)}
                </button>
              ))}
            </div>
          ) : prompt.op === "hit" ? (
            <p>
              {t(
                "打牠會令牠生氣，快樂減少 30%。不如輕輕摸摸牠吧。",
                "Hitting makes your pet angry and costs 30% joy. Try a gentle pat instead.",
              )}
            </p>
          ) : (
            <>
              <p>
                {prompt.item ? (
                  <>
                    {t("購買", "Buy")}{" "}
                    <b>
                      {t(
                        product(prompt.item.id)[1],
                        product(prompt.item.id)[2],
                      )}
                    </b>
                    <br />
                    {effect(prompt.item, t)}
                  </>
                ) : (
                  t("確認領養這位小夥伴？", "Adopt this new friend?")
                )}
              </p>
              <p>
                <b>
                  {t("扣除", "Spend ")} {toPoints(price)}
                </b>{" "}
                · {balance} → {balance - price}
              </p>
              {prompt.item && (
                <p className="pet-invite">
                  {prompt.item.need === "health"
                    ? t(
                        "確認後，試試用藥匙餵我吧！",
                        "After purchase, use the spoon to give me medicine.",
                      )
                    : prompt.item.need === "play"
                      ? t(
                          "買好後，跟我一起玩吧！",
                          "Play with me after purchase!",
                        )
                      : t(
                          "買好後，把它拖到我嘴邊吧！",
                          "After purchase, drag it to my mouth!",
                        )}
                </p>
              )}
            </>
          )}
          {retry && (
            <p role="alert">
              {t(
                "未能確認，請重試或關閉後重新整理。",
                "Could not confirm. Retry or close and refresh.",
              )}
            </p>
          )}
          <div className="pet-actions">
            <button disabled={busy} onClick={() => setPrompt(undefined)}>
              {t("取消", "Cancel")}
            </button>
            {prompt.op === "hit" && (
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void care("pat", prompt.species)}
              >
                {t("摸摸", "Pat")}
              </button>
            )}
            <button
              className={prompt.op === "hit" ? "pet-warning" : "button primary"}
              disabled={
                busy ||
                (!retry && balance < price && price > 0) ||
                (["name", "talk"].includes(prompt.op) && !text.trim())
              }
              onClick={() => void care(prompt.op, prompt.species)}
            >
              {prompt.op === "hit"
                ? t("仍然打牠", "Hit anyway")
                : retry
                  ? t("重試", "Retry")
                  : prompt.op === "adopt"
                    ? t("確認領養", "Confirm adoption")
                    : prompt.op === "buy"
                      ? t("確認購買", "Confirm purchase")
                      : prompt.op === "talk"
                        ? t("說話", "Say it")
                        : t("儲存", "Save")}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
