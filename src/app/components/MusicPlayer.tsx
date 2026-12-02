"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Siteye girildiğinde müziği olabildiğince erken çalar. Safari odaklı.
 *
 * NASIL ÇALIŞIYOR
 * ---------------
 * 1. Sayfa açılır açılmaz SESLİ oynatma denenir. Safari'de site için
 *    "Tüm otomatik oynatmalara izin ver / Allow All Auto-Play" seçiliyse
 *    (macOS Safari > Ayarlar > Web Siteleri > Otomatik Oynatma) müzik
 *    hiçbir dokunuş olmadan direkt çalar.
 * 2. Safari reddederse parça SESSİZ olarak arka planda oynatılmaya
 *    başlanır. Safari/iOS'ta sessiz video autoplay serbesttir.
 * 3. Kullanıcı ekranda herhangi bir yere dokunduğunda (yazı, boşluk,
 *    kaydırma, herhangi bir yer) ses ANINDA açılır; parça baştan
 *    başlamaz, kaldığı yerden devam eder.
 * 4. Müzik hiç başlamadıysa sağ altta tek dokunuşluk "Sesi aç" düğmesi
 *    görünür.
 *
 * Neden <video>? iOS Safari'de <audio> sessize alma anahtarından etkilenir
 * ve sesli autoplay hiçbir koşulda açılmaz. Görünmez <video playsinline>
 * ise sessiz modda da ses çıkarır ve sessiz autoplay'e izin verilir.
 *
 * DÜRÜST SINIR: iOS Safari, kullanıcı hiçbir yere dokunmadıysa sesli
 * oynatmaya İZİN VERMEZ. Bu bir site kısıtı değil, işletim sistemi
 * kuralıdır; kırılacak bir "bug" yoktur. Yapılabilecek en iyi şey budur:
 * müzik arkada sessizce akarken kullanıcı nereye dokunursa dokunsun
 * anında duyulur.
 *
 * Dosya: public/assets/music.mp3
 */

const MEDIA_SRC = "/assets/music.mp3";
const TARGET_VOLUME = 0.6;

// iOS'ta sesi gerçekten açan jestler. "scroll" tek başına iOS'ta yetmez
// ama diğerleriyle birlikte dinlemek zarar vermez.
const GESTURES: Array<keyof WindowEventMap> = [
  "pointerdown",
  "pointerup",
  "touchend",
  "touchstart",
  "mousedown",
  "keydown",
  "click",
];

export default function MusicPlayer() {
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const unlockedRef = useRef(false);

  const [unlocked, setUnlocked] = useState(false);
  const [armed, setArmed] = useState(false); // sessiz akıyor mu?
  const [hasError, setHasError] = useState(false);

  /** Sesli oynatmayı dene. Safari izin veriyorsa başlar. */
  const playAudible = useCallback(async (): Promise<boolean> => {
    const media = mediaRef.current;
    if (!media) return false;

    media.muted = false;
    media.volume = TARGET_VOLUME;

    try {
      await media.play();
      unlockedRef.current = true;
      setUnlocked(true);
      setArmed(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  /** Sessiz oynatma: Safari'de her zaman serbest. */
  const playMuted = useCallback(async (): Promise<boolean> => {
    const media = mediaRef.current;
    if (!media) return false;

    media.muted = true;

    try {
      await media.play();
      setArmed(true);
      return true;
    } catch {
      setArmed(false);
      return false;
    }
  }, []);

  /** İlk kullanıcı jestinde sesi aç — parçayı baştan başlatmadan. */
  const unlock = useCallback(async () => {
    const media = mediaRef.current;
    if (!media || unlockedRef.current) return;

    // Jest içinde sesi açmayı dene (en güvenilir yol).
    media.muted = false;
    media.volume = TARGET_VOLUME;

    try {
      await media.play();
      unlockedRef.current = true;
      setUnlocked(true);
      setArmed(false);
      return;
    } catch {
      // Yine de olmadıysa sessiz akışa geri dön.
      void playMuted();
    }
  }, [playMuted]);

  useEffect(() => {
    let disposed = false;

    const boot = async () => {
      const ok = await playAudible();
      if (ok || disposed) return;
      await playMuted(); // arkada sessizce akmaya başla
    };

    void boot();

    // Sayfanın herhangi bir yerindeki ilk etkileşim sesi açar.
    const onGesture = () => {
      void unlock();
    };

    GESTURES.forEach((event) =>
      window.addEventListener(event, onGesture, {
        passive: true,
        capture: true,
      }),
    );

    // Safari'de "site medya etkileşimi" kazandıkça sesli oynatma
    // açılabiliyor; periyodik olarak tekrar dene. Sessiz akış varsa
    // onu bozmamak için yalnızca gerçek bir kullanıcı aktivasyonu
    // oluştuysa dene.
    let ticks = 0;
    const retry = window.setInterval(() => {
      ticks += 1;
      const media = mediaRef.current;
      if (!media || unlockedRef.current || ticks > 20) {
        window.clearInterval(retry);
        return;
      }

      const active =
        (
          navigator as Navigator & {
            userActivation?: { hasBeenActive: boolean };
          }
        ).userActivation?.hasBeenActive ?? false;

      if (media.paused || active) {
        void playAudible();
      }
    }, 1500);

    const onPageShow = () => {
      if (!unlockedRef.current) void unlock();
    };

    window.addEventListener("pageshow", onPageShow);

    return () => {
      disposed = true;
      GESTURES.forEach((event) =>
        window.removeEventListener(event, onGesture, { capture: true }),
      );
      window.removeEventListener("pageshow", onPageShow);
      window.clearInterval(retry);
    };
  }, [playAudible, playMuted, unlock]);

  // Sekmeye geri dönüşte müziği sürdür.
  useEffect(() => {
    const onVisible = () => {
      const media = mediaRef.current;
      if (!document.hidden && media && media.paused) {
        if (media.muted) void playMuted();
        else void playAudible();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [playAudible, playMuted]);

  const toggle = () => {
    const media = mediaRef.current;
    if (!media) return;

    if (media.paused || !unlocked) {
      void unlock();
    } else {
      media.pause();
      unlockedRef.current = false;
      setUnlocked(false);
    }
  };

  return (
    <>
      {/* Görünmez medya. display:none iOS'ta oynatmayı engelleyebildiği
          için 1x1 px ve şeffaf tutuluyor. autoPlay + muted Safari'de
          sessiz akışı hemen başlatır. */}
      <video
        ref={mediaRef}
        src={MEDIA_SRC}
        loop
        muted
        playsInline
        autoPlay
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        controls={false}
        disablePictureInPicture
        style={{
          position: "fixed",
          left: 0,
          bottom: 0,
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
          zIndex: -1,
        }}
        onPlay={() => {
          const media = mediaRef.current;
          if (!media) return;
          if (media.muted) {
            setArmed(true);
          } else {
            unlockedRef.current = true;
            setUnlocked(true);
            setArmed(false);
          }
        }}
        onPause={() => {
          const media = mediaRef.current;
          if (media && !media.muted) {
            unlockedRef.current = false;
            setUnlocked(false);
          }
        }}
        onError={() => setHasError(true)}
      />

      {!hasError && unlocked && (
        <button
          type="button"
          onClick={toggle}
          aria-label="Müziği duraklat"
          title="Müziği duraklat"
          className="music-fab music-fab--playing"
        >
          ♪
        </button>
      )}

      {!hasError && !unlocked && (
        <button
          type="button"
          onClick={toggle}
          className="music-fab music-fab--prompt"
          aria-label="Müziğin sesini aç"
        >
          <span className="music-fab__pulse" aria-hidden="true" />
          <span className="music-fab__icon" aria-hidden="true">
            ♫
          </span>
          <span>{armed ? "Sesi açmak için dokun" : "Müziği başlat"}</span>
        </button>
      )}
    </>
  );
}
