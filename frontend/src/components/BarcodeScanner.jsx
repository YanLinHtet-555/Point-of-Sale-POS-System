import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";

export default function BarcodeScanner({ onScan, onClose }) {
  const videoRef    = useRef(null);
  const controlsRef = useRef(null);
  const inputRef    = useRef(null);
  const onScanRef   = useRef(onScan);
  const firedRef    = useRef(false);

  const canvasRef = useRef(null);

  const [devices,      setDevices]      = useState([]);
  const [deviceId,     setDeviceId]     = useState(null);
  const [cameraState,  setCameraState]  = useState("idle"); // idle | loading | active | error
  const [cameraMsg,    setCameraMsg]    = useState("");
  const [manualCode,   setManualCode]   = useState("");
  const [captureMsg,   setCaptureMsg]   = useState(null); // { type: ok|error, text }

  onScanRef.current = onScan;

  useEffect(() => { inputRef.current?.focus(); }, []);

  // Enumerate cameras on mount
  useEffect(() => {
    BrowserMultiFormatReader.listVideoInputDevices()
      .then(devs => {
        setDevices(devs);
        if (devs.length > 0) {
          const back = devs.find(d => /back|rear|environment/i.test(d.label));
          setDeviceId((back ?? devs[0]).deviceId);
        }
      })
      .catch(() => {});
  }, []);

  // Start / restart camera when deviceId changes and camera is active
  useEffect(() => {
    if (cameraState !== "active" || !deviceId) return;
    if (!videoRef.current) return;
    firedRef.current = false;

    const reader = new BrowserMultiFormatReader();
    reader
      .decodeFromVideoDevice(deviceId, videoRef.current, (result, _err, controls) => {
        controlsRef.current = controls;
        if (result && !firedRef.current) {
          firedRef.current = true;
          controls.stop();
          onScanRef.current(result.getText().trim());
        }
      })
      .then(controls => { controlsRef.current = controls; })
      .catch(e => {
        setCameraState("error");
        setCameraMsg(e?.message ?? "Could not start camera");
      });

    return () => { controlsRef.current?.stop(); };
  }, [cameraState, deviceId]);

  function handleClose() {
    controlsRef.current?.stop();
    onClose();
  }

  function handleManualKeyDown(e) {
    if (e.key !== "Enter") return;
    const code = manualCode.trim();
    if (!code) return;
    controlsRef.current?.stop();
    onScanRef.current(code);
  }

  function handleConfirm() {
    const code = manualCode.trim();
    if (!code) return;
    controlsRef.current?.stop();
    onScanRef.current(code);
  }

  async function startCamera() {
    setCameraState("loading");
    setCameraMsg("");
    try {
      // Request permission explicitly so listVideoInputDevices gets labels
      await navigator.mediaDevices.getUserMedia({ video: true });
      const devs = await BrowserMultiFormatReader.listVideoInputDevices();
      setDevices(devs);
      if (devs.length === 0) {
        setCameraState("error");
        setCameraMsg("No camera found on this device");
        return;
      }
      const back = devs.find(d => /back|rear|environment/i.test(d.label));
      setDeviceId((back ?? devs[0]).deviceId);
      setCameraState("active");
    } catch (e) {
      setCameraState("error");
      setCameraMsg(e?.message?.includes("Permission") || e?.name === "NotAllowedError"
        ? "Camera permission denied — allow camera access in your browser settings"
        : (e?.message ?? "Could not access camera"));
    }
  }

  function stopCamera() {
    controlsRef.current?.stop();
    setCameraState("idle");
  }

  async function handleCapture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    setCaptureMsg(null);

    canvas.width  = video.videoWidth  || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);

    try {
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromCanvas(canvas);
      controlsRef.current?.stop();
      onScanRef.current(result.getText().trim());
    } catch {
      setCaptureMsg({ type: "error", text: "No barcode found — hold steady and try again" });
      setTimeout(() => setCaptureMsg(null), 2500);
    }
  }

  return (
    <div
      onClick={handleClose}
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: "rgba(0,0,0,0.72)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "#111827",
          borderRadius: "var(--radius-lg)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.55)",
          padding: 20,
          width: "min(92vw, 480px)",
          display: "flex", flexDirection: "column", gap: 14,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "#ffffff" }}>Barcode Scanner</span>
          <button
            onClick={handleClose}
            style={{
              background: "rgba(255,255,255,0.12)", color: "#ffffff",
              border: "none", borderRadius: 6,
              padding: "4px 10px", fontSize: 13, fontWeight: 600,
            }}
          >
            Close
          </button>
        </div>

        {/* Physical scanner input */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.50)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>
            Scan with physical scanner or type barcode
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              ref={inputRef}
              type="text"
              placeholder="Barcode — press Enter to confirm"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              onKeyDown={handleManualKeyDown}
              style={{
                flex: 1,
                background: "rgba(255,255,255,0.10)",
                border: "1px solid rgba(255,255,255,0.25)",
                borderRadius: 6, color: "#ffffff",
                padding: "8px 12px", fontSize: 14, outline: "none",
              }}
              autoComplete="off"
            />
            <button
              onClick={handleConfirm}
              style={{
                background: "var(--primary)", color: "#ffffff",
                border: "none", borderRadius: 6,
                padding: "8px 16px", fontSize: 13, fontWeight: 600, flexShrink: 0,
              }}
            >
              Confirm
            </button>
          </div>
        </div>

        {/* Divider */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.12)" }} />
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", fontWeight: 600 }}>OR USE CAMERA</span>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.12)" }} />
        </div>

        {/* Camera section */}
        {cameraState === "idle" && (
          <button
            onClick={startCamera}
            style={{
              background: "rgba(46,125,209,0.20)",
              color: "#93c5fd",
              border: "1px solid rgba(46,125,209,0.40)",
              borderRadius: 8, padding: "12px 0",
              fontSize: 14, fontWeight: 600, width: "100%",
            }}
          >
            📷 Enable Camera Scanning
          </button>
        )}

        {cameraState === "loading" && (
          <div style={{ textAlign: "center", color: "rgba(255,255,255,0.50)", fontSize: 13, padding: "10px 0" }}>
            Requesting camera access…
          </div>
        )}

        {cameraState === "error" && (
          <div style={{
            background: "rgba(239,68,68,0.15)", color: "#fca5a5",
            border: "1px solid rgba(239,68,68,0.30)",
            borderRadius: 8, padding: "10px 14px", fontSize: 13, textAlign: "center",
          }}>
            {cameraMsg}
          </div>
        )}

        {cameraState === "active" && (
          <>
            {devices.length > 1 && (
              <select
                value={deviceId ?? ""}
                onChange={e => { controlsRef.current?.stop(); setDeviceId(e.target.value); }}
                style={{
                  background: "#1f2937", color: "#e5e7eb",
                  border: "1px solid #374151", borderRadius: 6,
                  padding: "6px 10px", fontSize: 13,
                }}
              >
                {devices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || d.deviceId}</option>
                ))}
              </select>
            )}

            <div style={{ position: "relative", borderRadius: 8, overflow: "hidden", background: "#000" }}>
              <video
                ref={videoRef}
                style={{ width: "100%", display: "block", maxHeight: "50vh", objectFit: "cover" }}
                muted
                playsInline
              />
              <div style={{
                position: "absolute", inset: 0,
                border: "2px solid rgba(46,125,209,0.80)",
                borderRadius: 8, pointerEvents: "none",
              }} />
              <div style={{
                position: "absolute", top: "50%", left: "10%", right: "10%",
                height: 2, background: "rgba(46,125,209,0.70)",
                boxShadow: "0 0 8px rgba(46,125,209,0.60)",
                transform: "translateY(-50%)", pointerEvents: "none",
              }} />
            </div>

            {/* Hidden canvas for snapshot decoding */}
            <canvas ref={canvasRef} style={{ display: "none" }} />

            {/* Capture feedback */}
            {captureMsg && (
              <div style={{
                background: captureMsg.type === "ok" ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)",
                color: captureMsg.type === "ok" ? "#6ee7b7" : "#fca5a5",
                border: `1px solid ${captureMsg.type === "ok" ? "rgba(16,185,129,0.30)" : "rgba(239,68,68,0.30)"}`,
                borderRadius: 8, padding: "8px 14px", fontSize: 13, textAlign: "center",
              }}>
                {captureMsg.text}
              </div>
            )}

            {/* Capture button + auto-detect note + stop */}
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={handleCapture}
                style={{
                  flex: 1,
                  background: "rgba(46,125,209,0.25)", color: "#93c5fd",
                  border: "1px solid rgba(46,125,209,0.50)", borderRadius: 6,
                  padding: "9px 0", fontSize: 13, fontWeight: 600,
                }}
              >
                📸 Capture & Decode
              </button>
              <button
                onClick={stopCamera}
                style={{
                  background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.55)",
                  border: "1px solid rgba(255,255,255,0.15)", borderRadius: 6,
                  padding: "9px 14px", fontSize: 12, flexShrink: 0,
                }}
              >
                Stop
              </button>
            </div>
            <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 11, textAlign: "center", margin: 0 }}>
              Auto-detects continuously · or press Capture for a manual snapshot
            </p>
          </>
        )}
      </div>
    </div>
  );
}
