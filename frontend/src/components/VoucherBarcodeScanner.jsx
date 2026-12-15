import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatOneDReader } from "@zxing/browser";
import { DecodeHintType } from "@zxing/library";
import { Close } from "@mui/icons-material";

let sharedOcrWorkerPromise;

const getOcrWorker = () => {
  if (!sharedOcrWorkerPromise) {
    sharedOcrWorkerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1);
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
        tessedit_pageseg_mode: "7",
      });
      return worker;
    })().catch((error) => {
      sharedOcrWorkerPromise = undefined;
      throw error;
    });
  }
  return sharedOcrWorkerPromise;
};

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
  const ocrCodeRef = useRef("");
  const ocrCandidateRef = useRef({ code: "", count: 0 });
  const seenCodesRef = useRef(new Set());
  const scanQueueRef = useRef([]);
  const processingRef = useRef(false);
  const [status, setStatus] = useState("starting");
  const [cameraError, setCameraError] = useState("");
  const [scanMode, setScanMode] = useState("barcode");
  const [ocrCode, setOcrCode] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);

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

    let ocrTimer = null;
    let ocrWorker = null;
    let recognizing = false;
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

    const handleCameraError = (error) => {
        if (cancelled) return;
        setCameraError(cameraErrorMessage(error));
        setStatus("error");
    };

    const startCamera = async () => {
      try {
        if (scanMode === "barcode") {
          const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
          const reader = new BrowserMultiFormatOneDReader(hints, {
            delayBetweenScanAttempts: 250,
            delayBetweenScanSuccess: 700,
          });
          controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
            if (cancelled || !result) return;
            const code = result.getText().trim().toUpperCase();
            if (!code || seenCodesRef.current.has(code)) return;
            seenCodesRef.current.add(code);
            scanQueueRef.current.push(code);
            void processQueue();
          });
          if (!cancelled) {
            setStatus("Camera ready. Point at a product barcode.");
            void processQueue();
          }
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setStatus("Loading text recognition…");
        ocrWorker = await getOcrWorker();
        if (cancelled) return;
        setStatus("Hold the tag steady and center the printed code in view.");
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        ocrTimer = window.setInterval(async () => {
          if (cancelled || !video.videoWidth || !video.videoHeight || !ocrWorker || recognizing) return;
          recognizing = true;
          setOcrBusy(true);
          try {
            // Product codes are printed on one short line below the barcode.
            // Cropping and resizing this strip avoids OCR over the whole camera frame.
            const cropX = Math.floor(video.videoWidth * 0.08);
            const cropY = Math.floor(video.videoHeight * 0.45);
            const cropWidth = Math.floor(video.videoWidth * 0.84);
            const cropHeight = Math.floor(video.videoHeight * 0.42);
            const scale = Math.min(1.5, 1000 / cropWidth);
            canvas.width = Math.floor(cropWidth * scale);
            canvas.height = Math.floor(cropHeight * scale);
            context.filter = "grayscale(1) contrast(1.35)";
            context.drawImage(video, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
            context.filter = "none";
            const { data } = await ocrWorker.recognize(canvas);
            const tokens = (data.text || "").toUpperCase().match(/[A-Z]{2,5}\s*[0-9]{3,6}/g) || [];
            const detected = tokens.sort((a, b) => b.length - a.length)[0];
            const normalized = detected?.replace(/\s+/g, "") || "";
            if (!ocrCodeRef.current && normalized) {
              if (data.confidence >= 65) {
                ocrCandidateRef.current = { code: normalized, count: 2 };
              } else if (ocrCandidateRef.current.code === normalized) {
                ocrCandidateRef.current.count += 1;
              } else {
                ocrCandidateRef.current = { code: normalized, count: 1 };
              }
            } else if (!ocrCodeRef.current) {
              ocrCandidateRef.current = { code: "", count: 0 };
            }
            if (!ocrCodeRef.current && ocrCandidateRef.current.count >= 2) {
              const confirmedCode = ocrCandidateRef.current.code;
              ocrCodeRef.current = confirmedCode;
              setOcrCode(confirmedCode);
              setStatus(`Possible product code: ${confirmedCode}. Check it before adding.`);
            }
          } catch {
            if (!cancelled) setStatus("Could not read the text. Move closer and steady the tag.");
          } finally {
            recognizing = false;
            if (!cancelled) setOcrBusy(false);
          }
        }, 600);
      } catch (error) {
        handleCameraError(error);
      }
    };
    void startCamera();

    return () => {
      cancelled = true;
      if (ocrTimer) window.clearInterval(ocrTimer);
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
  }, [paused, scanMode]);

  const addRecognizedCode = async () => {
    const selectedCode = ocrCode;
    if (!selectedCode) return;
    ocrCodeRef.current = "";
    ocrCandidateRef.current = { code: "", count: 0 };
    setStatus(`Checking ${selectedCode}…`);
    try {
      const result = await onScanRef.current(selectedCode);
      if (result?.choice) {
        setStatus(`Choose the matching inventory item for ${selectedCode}.`);
      } else {
        setStatus(result?.added ? `${selectedCode} added. Point at the next tag.` : `${selectedCode} checked.`);
      }
    } catch {
      setStatus(`Could not check ${selectedCode}. Try again or use manual entry.`);
    }
    setOcrCode("");
  };

  const retryOcr = () => {
    ocrCodeRef.current = "";
    ocrCandidateRef.current = { code: "", count: 0 };
    setOcrCode("");
    setStatus("Center only the printed Product Code in view.");
  };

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
              Scan product tag
            </h2>
            <p className="text-xs text-gray-500">Read the barcode or printed Product Code</p>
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
          <div className="flex gap-2" role="group" aria-label="Scanning method">
            <button type="button" onClick={() => { retryOcr(); setScanMode("barcode"); }} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${scanMode === "barcode" ? "border-matte-black bg-matte-black text-white" : "border-gray-300"}`}>
              Barcode
            </button>
            <button type="button" onClick={() => { retryOcr(); setScanMode("ocr"); }} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${scanMode === "ocr" ? "border-matte-black bg-matte-black text-white" : "border-gray-300"}`}>
              Printed code (OCR)
            </button>
          </div>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="aspect-video w-full rounded-xl bg-black object-cover"
          />
          {scanMode === "ocr" && !cameraError && !ocrCode && (
            <p className="text-center text-xs text-gray-500">
              Keep the printed Product Code near the center of the camera view.
            </p>
          )}
          {scanMode === "ocr" && ocrCode && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
              <div>
                <p className="text-xs text-gray-600">Check the recognized code</p>
                <p className="text-lg font-bold tracking-wide text-matte-black">{ocrCode}</p>
              </div>
              <button type="button" onClick={addRecognizedCode} disabled={ocrBusy} className="rounded-lg bg-matte-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Use code
              </button>
              <button type="button" onClick={retryOcr} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium">
                Try again
              </button>
            </div>
          )}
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
