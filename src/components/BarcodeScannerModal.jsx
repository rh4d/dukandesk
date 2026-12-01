import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, Flashlight, RefreshCw, ScanBarcode, X } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { playScanBeep } from '../utils/audio.js';

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.ITF
];

export default function BarcodeScannerModal({ open, onClose, onScan, title }) {
  const { t } = useLang();
  const rawId = useId().replace(/:/g, '');
  const readerId = `dd-barcode-reader-${rawId}`;

  const scannerRef = useRef(null);
  const handledRef = useRef(false);
  const mountedRef = useRef(false);

  const [cameras, setCameras] = useState([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');

  async function stopScanner() {
    const instance = scannerRef.current;
    if (!instance) return;
    scannerRef.current = null;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors if already stopped
    }
    try {
      await instance.clear();
    } catch {
      // Ignore clear errors
    }
    setTorchOn(false);
    setTorchSupported(false);
  }

  async function startCamera(targetCameraId = null) {
    if (!mountedRef.current) return;
    setStarting(true);
    setError('');
    setTorchSupported(false);
    setTorchOn(false);

    await stopScanner();

    try {
      const container = document.getElementById(readerId);
      if (!container) return;

      const scanner = new Html5Qrcode(readerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false
      });
      scannerRef.current = scanner;

      const config = {
        fps: 12,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const w = Math.min(280, Math.floor(viewfinderWidth * 0.82));
          const h = Math.min(180, Math.floor(viewfinderHeight * 0.58));
          return { width: Math.max(180, w), height: Math.max(120, h) };
        },
        aspectRatio: 1.333
      };

      const onDecoded = (decodedText) => {
        if (handledRef.current) return;
        const clean = String(decodedText || '').trim();
        if (!clean) return;
        handledRef.current = true;
        playScanBeep();
        stopScanner().finally(() => {
          onScan?.(clean);
          onClose?.();
        });
      };

      const cameraConfig = targetCameraId
        ? { deviceId: { exact: targetCameraId } }
        : { facingMode: 'environment' };

      try {
        await scanner.start(cameraConfig, config, onDecoded, () => {});
      } catch {
        // Fallback to first available camera (e.g. laptop webcam)
        const devices = await Html5Qrcode.getCameras();
        if (!devices || devices.length === 0) {
          throw new Error('NO_CAMERA');
        }
        setCameras(devices);
        const preferredIdx = devices.findIndex((d) => /back|rear|environment/i.test(d.label));
        const idx = preferredIdx >= 0 ? preferredIdx : 0;
        setCameraIndex(idx);
        await scanner.start(devices[idx].id, config, onDecoded, () => {});
      }

      if (!mountedRef.current) {
        await stopScanner();
        return;
      }

      // Discover cameras for switch button
      try {
        const devices = await Html5Qrcode.getCameras();
        if (mountedRef.current && Array.isArray(devices)) {
          setCameras(devices);
        }
      } catch {
        // Ignore enumerate errors
      }

      // Check torch / flash support
      try {
        const caps = scanner.getRunningTrackCameraCapabilities?.();
        const torchFeature = caps?.torchFeature?.();
        if (torchFeature && torchFeature.isSupported()) {
          setTorchSupported(true);
        }
      } catch {
        setTorchSupported(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = String(err?.message || err || '');
        if (msg.includes('NotAllowed') || msg.includes('Permission')) {
          setError(t.scanner.permissionDenied);
        } else {
          setError(t.scanner.cameraUnavailable);
        }
      }
    } finally {
      if (mountedRef.current) {
        setStarting(false);
      }
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    if (!open) {
      stopScanner();
      return () => {
        mountedRef.current = false;
      };
    }

    handledRef.current = false;
    setManualCode('');
    const timer = setTimeout(() => {
      startCamera(null);
    }, 80);

    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      mountedRef.current = false;
      stopScanner();
    };
  }, [open]);

  async function handleSwitchCamera() {
    if (cameras.length < 2) return;
    const nextIdx = (cameraIndex + 1) % cameras.length;
    setCameraIndex(nextIdx);
    await startCamera(cameras[nextIdx].id);
  }

  async function handleToggleTorch() {
    const scanner = scannerRef.current;
    if (!scanner || !torchSupported) return;
    try {
      const next = !torchOn;
      const caps = scanner.getRunningTrackCameraCapabilities?.();
      const torchFeature = caps?.torchFeature?.();
      if (torchFeature && torchFeature.isSupported()) {
        await torchFeature.apply(next);
        setTorchOn(next);
      }
    } catch {
      // Ignore torch toggle failure
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    handledRef.current = true;
    playScanBeep();
    stopScanner().finally(() => {
      onScan?.(clean);
      onClose?.();
    });
  }

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="modal-box scanner-modal" style={{ maxInlineSize: 500 }}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ScanBarcode size={20} color="var(--navy)" />
            {title || t.scanner.title}
          </h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t.common.close}>
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 0.85rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          {t.scanner.hint}
        </p>

        <div className="scanner-viewport-wrap">
          <div id={readerId} className="scanner-reader" />
          {!error && (
            <div className="scanner-frame-overlay" aria-hidden="true">
              <div className="scanner-reticle">
                <span className="corner tl" />
                <span className="corner tr" />
                <span className="corner bl" />
                <span className="corner br" />
                <span className="scanner-laser" />
              </div>
            </div>
          )}
          {starting && (
            <div className="scanner-status-overlay">
              <Camera size={22} />
              <span>{t.scanner.startingCamera}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="alert-banner alert-error" style={{ marginBlockStart: '0.85rem', marginBlockEnd: 0 }}>
            {error}
          </div>
        )}

        <div className="scanner-controls">
          {cameras.length > 1 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleSwitchCamera}>
              <RefreshCw size={15} />
              {t.scanner.switchCamera}
            </button>
          )}
          {torchSupported && (
            <button
              type="button"
              className={`btn btn-sm ${torchOn ? 'btn-amber' : 'btn-secondary'}`}
              onClick={handleToggleTorch}
            >
              <Flashlight size={15} />
              {torchOn ? t.scanner.torchOff : t.scanner.torchOn}
            </button>
          )}
          <span className="badge badge-stone" style={{ marginInlineStart: 'auto' }}>
            EAN-13 • UPC • Code-128 • QR
          </span>
        </div>

        <form onSubmit={handleManualSubmit} className="scanner-manual-form">
          <input
            className="input"
            dir="ltr"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={t.scanner.manualPlaceholder}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!manualCode.trim()}>
            {t.scanner.useCode}
          </button>
        </form>
      </div>
    </div>
  );
}
