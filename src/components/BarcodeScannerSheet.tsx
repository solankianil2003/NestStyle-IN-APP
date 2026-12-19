import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode, Search } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { apiRequest } from '../api/client';
import type { Product, ReturnHold } from '../types/api';
import { useApp } from '../context/AppContext';

interface BarcodeScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onSelectProduct?: (product: Product, matchedSku?: string) => void;
  onSelectReturnHold?: (hold: ReturnHold) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function BarcodeScannerSheet({
  open,
  onClose,
  onSelectProduct,
  onSelectReturnHold,
}: BarcodeScannerSheetProps) {
  const { showToast, t } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [holds, setHolds] = useState<ReturnHold[]>([]);
  const [matchedResult, setMatchedResult] = useState<{
    code: string;
    product?: Product;
    variantSku?: string;
    hold?: ReturnHold;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMatchedResult(null);
    setCameraError(null);
    Promise.all([
      apiRequest<{ products: Product[] }>('/api/products').catch(() => ({ products: [] })),
      apiRequest<{ items: ReturnHold[] }>('/api/return-holds').catch(() => ({ items: [] })),
    ]).then(([pRes, hRes]) => {
      setProducts(pRes.products || []);
      setHolds(hRes.items || []);
    });
  }, [open]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    let cancelled = false;
    let rafId = 0;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable in this browser. Enter or pick a SKU below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);

        if (window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8'],
          });
          const scanFrame = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                const val = codes[0]?.rawValue?.trim();
                if (val) {
                  handleLookup(val);
                  return;
                }
              }
            } catch {
              // ignore frame errors
            }
            rafId = requestAnimationFrame(scanFrame);
          };
          rafId = requestAnimationFrame(scanFrame);
        }
      } catch {
        setCameraError('Camera permission denied or no camera detected. Use manual SKU lookup below.');
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [open]);

  const handleLookup = (rawCode: string) => {
    const query = rawCode.trim().toUpperCase();
    if (!query) return;

    const matchedHold = holds.find(
      (h) =>
        h.sku.toUpperCase() === query ||
        h.orderNumber.toUpperCase() === query ||
        h.sku.toUpperCase().includes(query)
    );

    let matchedProd: Product | undefined;
    let matchedSku: string | undefined;
    for (const p of products) {
      const v = p.variants.find((vr) => vr.sku.toUpperCase() === query || vr.sku.toUpperCase().includes(query));
      if (v) {
        matchedProd = p;
        matchedSku = v.sku;
        break;
      }
      if (p.title.toUpperCase().includes(query)) {
        matchedProd = p;
        matchedSku = p.variants[0]?.sku;
        break;
      }
    }

    if (!matchedProd && !matchedHold) {
      showToast(`No SKU or Return Order matched "${rawCode}"`, 'error');
    } else {
      showToast(`Matched ${matchedSku || matchedHold?.orderNumber}`, 'success');
    }

    setMatchedResult({
      code: rawCode,
      product: matchedProd,
      variantSku: matchedSku,
      hold: matchedHold,
    });
  };

  const sampleSkus = products.flatMap((p) => p.variants.slice(0, 3).map((v) => v.sku)).slice(0, 4);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.scanSku}
      subtitle="Lookup SKU stock or jump straight to Return QC"
    >
      <div className="space-y-4">
        {/* Viewfinder */}
        <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-20'}`}
          />
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-48 h-28 rounded-xl border-2 border-indigo-400/90 shadow-[0_0_0_9999px_rgba(9,13,22,0.45)] flex items-center justify-center">
              <QrCode className="w-7 h-7 text-indigo-300/70" />
            </div>
          </div>
          {!cameraActive && (
            <div className="absolute inset-x-4 bottom-3 text-center">
              <p className="text-xs text-slate-300 bg-slate-900/90 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                {cameraError || 'Initializing camera viewfinder...'}
              </p>
            </div>
          )}
        </div>

        {/* Manual / Hardware scanner input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup(manualCode);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Scan or type SKU / Order # (e.g. UF-TP-BLK-L)"
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
          >
            Lookup
          </button>
        </form>

        {/* Quick live SKUs */}
        {sampleSkus.length > 0 && (
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Quick SKU Lookup
            </p>
            <div className="flex flex-wrap gap-2">
              {sampleSkus.map((sku) => (
                <button
                  key={sku}
                  type="button"
                  onClick={() => {
                    setManualCode(sku);
                    handleLookup(sku);
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num font-medium hover:border-indigo-500 transition-colors"
                >
                  {sku}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Match result */}
        {matchedResult && (matchedResult.product || matchedResult.hold) && (
          <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Scanned: {matchedResult.code}</span>
            </div>

            {matchedResult.product && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{matchedResult.product.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                    {matchedResult.variantSku} · Stock: {matchedResult.product.totalStock} pcs
                  </p>
                </div>
                {onSelectProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProduct(matchedResult.product!, matchedResult.variantSku);
                      onClose();
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 text-white text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Open Stock
                  </button>
                )}
              </div>
            )}

            {matchedResult.hold && (
              <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    Return Hold #{matchedResult.hold.orderNumber}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {matchedResult.hold.status} · {matchedResult.hold.remainingQty} pcs pending
                  </p>
                </div>
                {onSelectReturnHold && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectReturnHold(matchedResult.hold!);
                      onClose();
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Inspect QC
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
