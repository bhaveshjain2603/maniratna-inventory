import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatOneDReader } from "@zxing/browser";
import { DecodeHintType } from "@zxing/library";
import { Close } from "@mui/icons-material";

const cameraErrorMessage = (error) => {
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "Camera access was denied. Allow camera permission in your browser settings, then try again.";
  }
  if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
    return "No camera was found on this device.";
  }
  if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
    return "The camera is busy or unavailable. Close other apps using the camera and retry.";
  }
  return error?.message || "Unable to start the camera. Check camera permission and try again.";
};

const VoucherBarcodeScanner = ({ onScan, onClose, paused = false }) => {
  const videoRef = useRef(null);
  const onScanRef = useRef(onScan);
  const seenCodesRef = useRef(new Set());
  const scanQueueRef = useRef([]);
  const processingRef = useRef(false);
  const [status, setStatus] = useState("starting");
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let cancelled = false;
    let controls = null;
    const video = videoRef.current;

    if (paused) {
      setStatus("paused");
      return undefined;
    }

    setCameraError("");
    setStatus("starting");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera scanning requires a secure HTTPS connection and a supported browser.");
      setStatus("error");
      return undefined;
    }

    const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
    const reader = new BrowserMultiFormatOneDReader(hints, {
      delayBetweenScanAttempts: 250,
      delayBetweenScanSuccess: 700,
    });
    const processQueue = async () => {
      if (cancelled || paused || processingRef.current) return;
      const code = scanQueueRef.current.shift();
      if (!code) return;

      processingRef.current = true;
      let needsProductChoice = false;
      setStatus(`Checking ${code}…`);
      try {
        const result = await onScanRef.current(code);
        needsProductChoice = Boolean(result?.choice);
        if (cancelled) return;
        setStatus(
          result?.choice
            ? `Choose the matching inventory item for ${code}.`
            : result?.added
              ? `${code} added. Point at the next barcode.`
              : `${code} was checked. Point at the next barcode.`,
        );
      } catch {
        if (!cancelled) setStatus("Could not add that barcode. Point at the next tag or close the scanner.");
      } finally {
        processingRef.current = false;
        if (!cancelled && !needsProductChoice) void processQueue();
      }
    };

    reader
      .decodeFromVideoDevice(undefined, video, (result) => {
        if (cancelled || !result) return;
        const code = result.getText().trim().toUpperCase();
        if (!code || seenCodesRef.current.has(code)) return;

        seenCodesRef.current.add(code);
        scanQueueRef.current.push(code);
        void processQueue();
      })
      .then((scannerControls) => {
        controls = scannerControls;
        if (cancelled) {
          controls.stop();
          return;
        }
        setStatus("Camera ready. Point at a product barcode.");
        void processQueue();
      })
      .catch((error) => {
        if (cancelled) return;
        setCameraError(cameraErrorMessage(error));
        setStatus("error");
      });

    return () => {
      cancelled = true;
      controls?.stop();
      const stream = video?.srcObject;
      if (stream && typeof stream.getTracks === "function") {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (video) {
        video.pause();
        video.srcObject = null;
      }
    };
  }, [paused]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="voucher-scanner-title"
        className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <div>
            <h2 id="voucher-scanner-title" className="font-semibold text-matte-black">
              Scan product barcode
            </h2>
            <p className="text-xs text-gray-500">Use the printed Product Code barcode</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-lg p-2 hover:bg-gray-100"
          >
            <Close />
          </button>
        </header>

        <div className="space-y-3 p-4 sm:p-5">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="aspect-video w-full rounded-xl bg-black object-cover"
          />
          {cameraError ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {cameraError}
            </p>
          ) : (
            <p aria-live="polite" className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
              {status}
            </p>
          )}
          {paused && !cameraError && (
            <p className="text-xs text-gray-500">Camera paused while you choose the matching inventory item.</p>
          )}
        </div>
      </section>
    </div>
  );
};

export default VoucherBarcodeScanner;
