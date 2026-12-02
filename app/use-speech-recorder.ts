import { useEffect, useRef, useState } from "react";
// The browser recognition engine checks vocabulary, not a phonetic pronunciation score.
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

// Each mounted question owns its microphone, recorder, recognition session and object URL.
export default function useSpeechRecorder({
  lang,
  disabled = false,
  seconds = 8,
  onTranscript,
}: {
  lang: "zh" | "en";
  disabled?: boolean;
  seconds?: number;
  onTranscript: (text: string) => Promise<string>;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const supported = Boolean(
    (window as RecognitionWindow).SpeechRecognition ||
    (window as RecognitionWindow).webkitSpeechRecognition,
  );
  const [listening, setListening] = useState(false),
    [checking, setChecking] = useState(false),
    [heard, setHeard] = useState(""),
    [notice, setNotice] = useState(""),
    [clip, setClip] = useState("");
  const recognition = useRef<Recognition | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    timeout = useRef<ReturnType<typeof setTimeout> | null>(null),
    clipRef = useRef(""),
    live = useRef(true),
    active = useRef(false);
  function stopRecorder() {
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      active.current = false;
      recognition.current?.abort();
      stopRecorder();
      if (timeout.current) clearTimeout(timeout.current);
      if (clipRef.current) URL.revokeObjectURL(clipRef.current);
    };
  }, []);
  async function record() {
    if (active.current || disabled || !supported) return;
    active.current = true;
    setListening(true);
    setNotice("");
    setHeard("");
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error("unsupported");
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (!live.current) {
        micStream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = micStream;
      const chunks: BlobPart[] = [],
        rec = new MediaRecorder(micStream);
      recorder.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        if (!live.current || !chunks.length) return;
        if (clipRef.current) URL.revokeObjectURL(clipRef.current);
        const url = URL.createObjectURL(
          new Blob(chunks, { type: rec.mimeType }),
        );
        clipRef.current = url;
        setClip(url);
      };
      const Constructor =
        (window as RecognitionWindow).SpeechRecognition ||
        (window as RecognitionWindow).webkitSpeechRecognition!;
      const speech = new Constructor();
      recognition.current = speech;
      speech.lang = "en-GB";
      speech.continuous = false;
      speech.interimResults = false;
      speech.maxAlternatives = 1;
      let received = false;
      speech.onresult = (e) => {
        if (!live.current) return;
        received = true;
        const text = e.results[0]?.[0]?.transcript ?? "";
        setHeard(text);
        setChecking(true);
        stopRecorder();
        void onTranscript(text)
          .then((message) => {
            if (live.current) {
              setNotice(message);
              setChecking(false);
            }
          })
          .catch(() => {
            if (live.current) {
              setNotice(
                t(
                  "未能核對，請再錄一次。",
                  "Could not check. Please record again.",
                ),
              );
              setChecking(false);
            }
          });
      };
      speech.onerror = (e) => {
        if (!live.current) return;
        received = true;
        setNotice(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? t(
                "麥克風或語音服務未獲允許。請在瀏覽器設定中允許後再試。",
                "Microphone or speech service permission was denied. Allow it in browser settings and try again.",
              )
            : e.error === "network"
              ? t(
                  "語音服務未能連線，請檢查網絡或改用支援的 Chrome／Edge。",
                  "The speech service could not connect. Check your network or use a supported Chrome / Edge browser.",
                )
              : t(
                  "未能辨識清晰語音，請再錄一次。",
                  "Speech was not clear enough to recognise. Please record again.",
                ),
        );
      };
      speech.onend = () => {
        stopRecorder();
        if (timeout.current) clearTimeout(timeout.current);
        active.current = false;
        if (live.current) {
          setListening(false);
          if (!received)
            setNotice(
              t(
                "未辨識到詞彙，請再試一次。",
                "No word was recognised. Please try again.",
              ),
            );
        }
      };
      rec.start();
      speech.start();
      timeout.current = setTimeout(() => speech.stop(), seconds * 1000);
    } catch (error) {
      stopRecorder();
      active.current = false;
      if (live.current) {
        setListening(false);
        setNotice(
          error instanceof Error && error.message === "unsupported"
            ? t(
                "這個瀏覽器不支援錄音，請改用支援的 Chrome／Edge。",
                "Recording is not supported in this browser. Try a supported Chrome / Edge browser.",
              )
            : t(
                "無法使用麥克風。請連接麥克風及允許瀏覽器錄音。",
                "The microphone is unavailable. Connect a microphone and allow recording.",
              ),
        );
      }
    }
  }

  return {
    supported,
    listening,
    checking,
    heard,
    notice,
    clip,
    record,
    stop: () => recognition.current?.stop(),
  };
}
