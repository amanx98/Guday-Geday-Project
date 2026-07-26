"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "./language-provider";
import { Button } from "./ui";

/**
 * In-browser camera. Needed because a single <input capture> often opens the
 * file picker on desktop and some mobile browsers, so "Take photo" never works.
 */
export function CameraCapture({
  open,
  onClose,
  onCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const { t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setError(null);
    setReady(false);

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          t(
            "ይህ መሳሪያ ካሜራ አይደግፍም። ከታች ፋይል ይምረጡ።",
            "This device cannot open the camera. Choose a file instead."
          )
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setReady(true);
        }
      } catch {
        setError(
          t(
            "ካሜራውን መክፈት አልተቻለም። ፈቃድ ይስጡ ወይም ፋይል ይምረጡ።",
            "Could not open the camera. Allow permission or choose a file."
          )
        );
      }
    }

    void start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [open, t]);

  function snap() {
    const video = videoRef.current;
    if (!video || !ready) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `kebele-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        onCapture(file);
        onClose();
      },
      "image/jpeg",
      0.92
    );
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="text-sm font-medium">
          {t("ሰነዱን ፎቶ አንሳ", "Photograph the document")}
        </p>
        <Button variant="ghost" onClick={onClose} className="text-white">
          {t("ዝጋ", "Close")}
        </Button>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-3">
        {error ? (
          <p className="max-w-sm text-center text-sm text-white/80">{error}</p>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="max-h-full w-full rounded-2xl object-contain"
          />
        )}
      </div>

      <div className="flex items-center justify-center gap-3 px-4 py-5">
        <Button
          onClick={snap}
          disabled={!ready || Boolean(error)}
          className="min-w-40"
        >
          {t("ፎቶ አንሳ", "Take photo")}
        </Button>
      </div>
    </div>
  );
}
