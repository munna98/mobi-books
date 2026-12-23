"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, X } from "lucide-react";

export function CameraImeiScanner({
  onDetected,
}: {
  onDetected: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const BD = (window as any).BarcodeDetector;
        if (!BD) {
          setStatus(
            "Live barcode detection is not supported in this browser; please type or use a USB scanner."
          );
          return;
        }
        const detector = new BD({
          formats: ["code_128", "ean_13", "qr_code", "code_39"],
        });

        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              onDetected(barcodes[0].rawValue);
              setOpen(false);
              return;
            }
          } catch {
            // ignore frame errors
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setStatus("Camera permission denied or no camera found.");
      }
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onDetected]);

  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0"
        title={open ? "Close Camera" : "Scan IMEI / Barcode"}
        aria-label={open ? "Close Camera" : "Scan IMEI / Barcode"}
        onClick={() => {
          setStatus(null);
          setOpen((v) => !v);
        }}
      >
        {open ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
      </Button>
      {open && (
        <div className="mt-2 border rounded-lg p-2 bg-black text-white space-y-1">
          <video ref={videoRef} className="w-full max-h-56 rounded object-cover" muted playsInline />
          {status && <div className="text-xs text-amber-300">{status}</div>}
        </div>
      )}
    </div>
  );
}
