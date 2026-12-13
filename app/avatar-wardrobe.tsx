import { useEffect, useRef, useState } from "react";
import { Check, LockKeyhole, Shirt, Star, ShoppingBag } from "lucide-react";
import SchoolAvatar, { type AvatarProfile } from "./school-avatar";
import AvatarHairShop, { type Hairstyle } from "./avatar-hair-shop";
import { DEMON_SLAYER_IDS } from "./anime-avatar-parts";
import { WishButton } from "./learning-context";
export type Outfit = {
  id: string;
  zh: string;
  en: string;
  cost: number;
  sale_month?: number | null;
  collection?: string | null;
  availableToBuy?: boolean;
};
type Props = {
  student: AvatarProfile & {
    id: string;
    zh: string;
    en: string;
    balance: number;
  };
  outfits: Outfit[];
  owned: string[];
  hairstyles: Hairstyle[];
  ownedHairstyles: string[];
  lang: "zh" | "en";
  busy: boolean;
  action: (body: Record<string, unknown>) => Promise<unknown>;
};
export default function AvatarWardrobe({
  student,
  outfits,
  owned,
  hairstyles,
  ownedHairstyles,
  lang,
  busy,
  action,
}: Props) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [style, setStyle] = useState(student.avatar_style ?? "neutral"),
    [outfit, setOutfit] = useState(student.avatar_outfit ?? "uniform"),
    [hair, setHair] = useState(student.avatar_hair ?? "original"),
    [hairColor, setHairColor] = useState(
      student.avatar_hair_color ?? "#423238",
    ),
    [purchase, setPurchase] = useState<(Outfit & { kind?: "hair" }) | null>(
      null,
    ),
    [saved, setSaved] = useState(false);
  const purchaseId = useRef<string | null>(null);
  const dialog = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (purchase) dialog.current?.showModal();
  }, [purchase]);
  useEffect(() => {
    setHair(student.avatar_hair ?? "original");
    setHairColor(student.avatar_hair_color ?? "#423238");
    setStyle(student.avatar_style ?? "neutral");
    setOutfit(student.avatar_outfit ?? "uniform");
  }, [
    student.id,
    student.avatar_style,
    student.avatar_outfit,
    student.avatar_hair,
    student.avatar_hair_color,
  ]);
  const validStyle = style === "boy" || style === "girl";
  const validColour = /^#[0-9a-f]{6}$/i.test(hairColor);
  const avatarDraft = {
    avatar_style: style,
    avatar_outfit: outfit,
    avatar_hair: hair,
    avatar_hair_color: hairColor,
  };
  const changeStyle = (next: string) => {
    setStyle(next);
    setSaved(false);
    const selected = hairstyles.find((h) => h.id === hair);
    if (selected && selected.style !== "any" && selected.style !== next)
      setHair("original");
  };
  const save = async () => {
    if (
      await action({
        action: "avatar_save",
        style,
        outfitId: outfit,
        hairId: hair,
        hairColor,
      })
    )
      setSaved(true);
  };
  const isOwned = (o: Outfit) => o.cost === 0 || owned.includes(o.id);
  const select = (o: Outfit) => {
    setSaved(false);
    if (isOwned(o)) setOutfit(o.id);
    else if (o.availableToBuy !== false) {
      purchaseId.current = crypto.randomUUID();
      setPurchase(o);
    }
  };
  const purchaseAvailable =
    !purchase ||
    purchase.kind === "hair" ||
    outfits.find((o) => o.id === purchase.id)?.availableToBuy !== false;
  const paidCard = (o: Outfit) => (
    <div key={o.id} className="wish-outfit">
      <button
        disabled={busy || (!isOwned(o) && o.availableToBuy === false)}
        className={"outfit-card " + (outfit === o.id ? "selected" : "")}
        aria-pressed={outfit === o.id}
        onClick={() => select(o)}
      >
        {o.sale_month === 12 && (
          <span className="christmas-badge">
            ✦ {t("12 月限定", "December exclusive")}
          </span>
        )}
        <SchoolAvatar
          profile={{ ...avatarDraft, avatar_outfit: o.id }}
          label={t(o.zh, o.en)}
        />
        <strong>{t(o.zh, o.en)}</strong>
        <span>
          {isOwned(o) ? (
            <>
              <Check size={14} />
              {t("已擁有 · 全年換穿", "Owned · Wear all year")}
            </>
          ) : o.availableToBuy === false ? (
            <>
              <LockKeyhole size={13} />
              {t("12 月開放購買", "Available in December")}
            </>
          ) : (
            <>
              <ShoppingBag size={13} />
              {o.cost} {t("分 · 購買", "points · Buy")}
            </>
          )}
        </span>
      </button>
      {!isOwned(o) && (
        <WishButton kind="outfit" id={o.id} label={t(o.zh, o.en)} />
      )}
    </div>
  );
  return (
    <section className="avatar-wardrobe">
      <div className="avatar-showcase panel">
        <div className="avatar-stage">
          <span className="avatar-stage-spark one">✦</span>
          <span className="avatar-stage-spark two">✧</span>
          <SchoolAvatar
            profile={avatarDraft}
            label={t("我的造型預覽", "My avatar preview")}
          />
        </div>
        <h2>{lang === "zh" ? student.zh : student.en}</h2>
        <p>{t("你的模樣，由你決定。", "Your look, your choice.")}</p>
        <strong className="avatar-balance">
          <Star size={18} />
          {student.balance} {t("可用積分", "available points")}
        </strong>
        <div
          className="login-tabs avatar-style-picker"
          aria-label={t("選擇造型", "Choose avatar style")}
        >
          <button
            disabled={busy}
            aria-pressed={style === "boy"}
            className={style === "boy" ? "active" : ""}
            onClick={() => {
              changeStyle("boy");
              setSaved(false);
            }}
          >
            {t("男生造型", "Boy style")}
          </button>
          <button
            disabled={busy}
            aria-pressed={style === "girl"}
            className={style === "girl" ? "active" : ""}
            onClick={() => {
              changeStyle("girl");
              setSaved(false);
            }}
          >
            {t("女生造型", "Girl style")}
          </button>
        </div>
        {!validStyle && (
          <p>
            {t(
              "先選擇男生或女生造型，再儲存。",
              "Choose a boy or girl style before saving.",
            )}
          </p>
        )}
        <button
          className="button primary"
          disabled={busy || !validStyle || !validColour}
          onClick={save}
        >
          <Check size={18} />
          {t("儲存我的造型", "Save my avatar")}
        </button>
        {saved && (
          <p className="avatar-saved" role="status">
            {t(
              "已儲存！老師掃 QR 即可看見最新造型。",
              "Saved! Your latest avatar appears when your QR is scanned.",
            )}
          </p>
        )}
      </div>
      <div className="wardrobe-catalog">
        <AvatarHairShop
          styles={hairstyles}
          owned={ownedHairstyles}
          style={style}
          hair={hair}
          color={hairColor}
          lang={lang}
          busy={busy}
          canSave={validStyle && validColour}
          onSave={() => void save()}
          onColor={(v) => {
            setHairColor(v);
            setSaved(false);
          }}
          onSelect={(h) => {
            setSaved(false);
            if (h.cost === 0 || ownedHairstyles.includes(h.id)) setHair(h.id);
            else {
              purchaseId.current = crypto.randomUUID();
              setPurchase({ ...h, kind: "hair" });
            }
          }}
        />
        <section className="wardrobe-section">
          <div className="section-heading">
            <div>
              <h2>
                <Shirt size={20} />
                {t("我的免費服飾", "My free outfits")}
              </h2>
              <p>
                {t(
                  "校服與體育服，免費自由換穿。",
                  "Switch between school uniform and PE kit for free.",
                )}
              </p>
            </div>
            <span className="pill behavior">FREE</span>
          </div>
          <div className="outfit-grid">
            {outfits
              .filter((o) => o.cost === 0)
              .map((o) => (
                <button
                  disabled={busy}
                  key={o.id}
                  className={
                    "outfit-card " + (outfit === o.id ? "selected" : "")
                  }
                  aria-pressed={outfit === o.id}
                  onClick={() => select(o)}
                >
                  <SchoolAvatar
                    profile={{ ...avatarDraft, avatar_outfit: o.id }}
                    label={t(o.zh, o.en)}
                  />
                  <strong>{t(o.zh, o.en)}</strong>
                  <span>{t("免費 · 已擁有", "Free · Owned")}</span>
                </button>
              ))}
          </div>
        </section>
        <section
          className="wardrobe-section christmas-collection"
          aria-labelledby="christmas-title"
        >
          <div className="section-heading">
            <div>
              <span className="christmas-eyebrow">DECEMBER MAGIC</span>
              <h2 id="christmas-title">
                🎄 {t("12 月聖誕限定", "Christmas collection")}
              </h2>
              <p>
                {t(
                  "12 月限定購買，買下後全年都能換穿。",
                  "Shop in December. Keep your festive favourites all year.",
                )}
              </p>
            </div>
            <span className="christmas-season">12 / DEC</span>
          </div>
          <div className="outfit-grid">
            {outfits
              .filter(
                (o) => o.sale_month === 12 && o.collection !== "demon-slayer",
              )
              .map(paidCard)}
          </div>
          <p className="christmas-footnote">
            ✧{" "}
            {t(
              "購買月份按香港時間計算 · 男女造型都可穿著",
              "Sale dates follow Hong Kong time · Available for both avatar styles",
            )}
          </p>
        </section>
        <section
          className="wardrobe-section christmas-collection anime-collection"
          aria-labelledby="anime-title"
        >
          <div className="section-heading">
            <div>
              <span className="christmas-eyebrow">
                DECEMBER ANIME COLLECTION
              </span>
              <h2 id="anime-title">
                ✦{" "}
                {t("12 月動漫限定・鬼滅之刃", "December Anime · Demon Slayer")}
              </h2>
              <p>
                {t(
                  "每套 70 分 · 12 月限定購買，購買後全年換穿。",
                  "70 points each · Buy in December and wear all year.",
                )}
              </p>
            </div>
            <span className="christmas-season">12 / DEC</span>
          </div>
          <div className="outfit-grid">
            {outfits
              .filter((o) => o.collection === "demon-slayer")
              .sort(
                (a, b) =>
                  DEMON_SLAYER_IDS.indexOf(a.id) -
                  DEMON_SLAYER_IDS.indexOf(b.id),
              )
              .map(paidCard)}
          </div>
          <p className="christmas-footnote">
            ✧{" "}
            {t(
              "男女造型都可穿著 · 保留你選擇的髮型與髮色",
              "Available for both avatar styles · Keep your chosen hairstyle and colour",
            )}
          </p>
        </section>
        <section className="wardrobe-section">
          <div className="section-heading">
            <div>
              <h2>
                <ShoppingBag size={20} />
                {t("星賞服飾商店", "Star style shop")}
              </h2>
              <p>
                {t(
                  "用努力賺來的積分，換一個新造型。",
                  "Treat your avatar with points you have earned.",
                )}
              </p>
            </div>
          </div>
          <div className="outfit-grid">
            {outfits.filter((o) => o.cost > 0 && !o.sale_month).map(paidCard)}
          </div>
        </section>
      </div>
      {purchase && (
        <dialog
          ref={dialog}
          className="wardrobe-confirm"
          aria-labelledby="outfit-confirm-title"
          onCancel={(e) => {
            if (busy) e.preventDefault();
            else setPurchase(null);
          }}
        >
          <SchoolAvatar
            profile={{
              ...avatarDraft,
              ...(purchase.kind === "hair"
                ? { avatar_hair: purchase.id }
                : { avatar_outfit: purchase.id }),
            }}
            label={t(purchase.zh, purchase.en)}
          />
          <h2 id="outfit-confirm-title">
            {purchase.kind === "hair"
              ? t("解鎖並使用髮型", "Unlock and use hairstyle")
              : t("購買並穿上", "Buy and wear")}{" "}
            · {t(purchase.zh, purchase.en)}
          </h2>
          <p>
            {t(
              `花費 ${purchase.cost} 分，購買後可永久使用。`,
              `Spend ${purchase.cost} points to own this ${purchase.kind === "hair" ? "hairstyle" : "outfit"} permanently.`,
            )}
          </p>
          <p>
            {t("購買後餘額", "Balance after purchase")}：
            {student.balance - purchase.cost}
          </p>
          {!purchaseAvailable && (
            <p className="form-error">
              {t(
                "這款服飾只在 12 月開放購買。",
                "This outfit is only on sale in December.",
              )}
            </p>
          )}
          {!validColour && (
            <p className="form-error">
              {t(
                "請先輸入有效的髮色色碼。",
                "Enter a valid hair colour first.",
              )}
            </p>
          )}
          {!validStyle && (
            <p className="form-error">
              {t(
                "請先選擇男生或女生造型。",
                "Choose a boy or girl style first.",
              )}
            </p>
          )}
          {student.balance < purchase.cost && (
            <p className="form-error">
              {t(
                "積分不足，繼續努力儲分吧！",
                "Not enough points yet. Keep earning!",
              )}
            </p>
          )}
          <div className="wardrobe-confirm-actions">
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => setPurchase(null)}
            >
              {t("取消", "Cancel")}
            </button>
            <button
              className="button primary"
              disabled={
                busy ||
                !validStyle ||
                !validColour ||
                !purchaseAvailable ||
                student.balance < purchase.cost
              }
              onClick={async () => {
                const result = await action({
                  action: purchase.kind === "hair" ? "hair_buy" : "avatar_buy",
                  style,
                  outfitId: purchase.kind === "hair" ? outfit : purchase.id,
                  hairId: purchase.kind === "hair" ? purchase.id : hair,
                  hairColor,
                  requestId: purchaseId.current,
                });
                if (result) {
                  setPurchase(null);
                  setSaved(true);
                }
              }}
            >
              {t("確認購買", "Confirm purchase")}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
