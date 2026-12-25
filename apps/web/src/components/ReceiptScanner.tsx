'use client';

import { useEffect, useRef, useState } from 'react';
import { BlobImage } from '@/components/BlobImage';
import { CameraView, ScannerDialog } from '@/components/ScannerDialog';
import { Banner, Button } from '@/components/ui';
import { useBillCamera } from '@/hooks/useBillCamera';
import { ApiError } from '@/lib/api';
import { toJpeg } from '@/lib/photo-file';
import { readReceipt, type ScannedFields } from '@/lib/receipt';

export interface Scan {
  bill: Blob;
  fields: ScannedFields;
  /** Why the user has to type the details, unless that was their own choice. */
  problem?: { title: string; text: string };
}

const TYPE_IT = 'Type the details below. The photo is saved with your item.';

function problemFor(error: unknown): Scan['problem'] {
  if (error instanceof ApiError) {
    const title =
      error.status === 429
        ? 'Too many scans in a minute'
        : 'Bills can’t be read right now';
    return { title, text: TYPE_IT };
  }
  return { title: 'No internet connection', text: TYPE_IT };
}

/** Camera and reading, full screen. The form then shows what was found. */
export function ReceiptScanner({
  onClose,
  onScan,
}: {
  onClose: () => void;
  onScan: (scan: Scan) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const abortRef = useRef<AbortController>(undefined);
  const [bill, setBill] = useState<Blob>();
  const [isUnreadable, setIsUnreadable] = useState(false);

  useEffect(() => () => abortRef.current?.abort(), []);

  const read = async (photo: Blob) => {
    // The camera and a tap can both take the photo at the same moment.
    if (abortRef.current && !abortRef.current.signal.aborted) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setIsUnreadable(false);

    let jpeg: Blob;
    try {
      jpeg = await toJpeg(photo, false);
    } catch {
      controller.abort();
      setIsUnreadable(true);
      return;
    }
    if (signal.aborted) return;
    setBill(jpeg);
    try {
      const fields = await readReceipt(jpeg, signal);
      if (signal.aborted) return;
      const isEmpty = Object.keys(fields).length === 0;
      onScan({
        bill: jpeg,
        fields,
        problem: isEmpty
          ? { title: 'We couldn’t read this bill', text: TYPE_IT }
          : undefined,
      });
    } catch (error) {
      if (signal.aborted) return;
      onScan({ bill: jpeg, fields: {}, problem: problemFor(error) });
    }
  };

  const camera = useBillCamera(videoRef, !bill, (photo) => void read(photo));

  if (bill) {
    return (
      <ScannerDialog label="Scan receipt" closeLabel="Cancel" onClose={onClose}>
        <div className="cv-scanner__view">
          <div className="cv-scanner__guide">
            <BlobImage blob={bill} alt="Your bill" />
          </div>
          <div className="cv-scanner__reading" role="status">
            <h2>Reading your bill</h2>
            <p>
              This takes a few seconds. You can check every detail before
              saving.
            </p>
          </div>
        </div>
        <footer className="cv-scanner__one">
          <Button
            block
            variant="secondary"
            onClick={() => onScan({ bill, fields: {} })}
          >
            Type it myself
          </Button>
        </footer>
      </ScannerDialog>
    );
  }

  return (
    <ScannerDialog
      label="Scan receipt"
      closeLabel="Close camera"
      onClose={onClose}
      camera={camera}
    >
      <CameraView
        videoRef={videoRef}
        camera={camera}
        subject="bill"
        hint="Fit the whole bill inside the corners"
        notice={
          isUnreadable && (
            <Banner kind="error" title="This photo can’t be opened">
              Choose another photo, or take a new one.
            </Banner>
          )
        }
        shutter={
          <button
            type="button"
            className="cv-scanner__shutter"
            aria-label="Take photo"
            onClick={camera.takePhoto}
          />
        }
        onPick={(file) => void read(file)}
      />
    </ScannerDialog>
  );
}
