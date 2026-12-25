'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BlobImage } from '@/components/BlobImage';
import { CameraView, ScannerDialog } from '@/components/ScannerDialog';
import { Banner, Button } from '@/components/ui';
import { useBillCamera } from '@/hooks/useBillCamera';
import type { BillReading } from '@/lib/bill/judge';
import { BillReader } from '@/lib/bill/reader';
import { toJpeg } from '@/lib/photo-file';
import type { ScannedFields } from '@/lib/receipt';

export interface Scan {
  bill: Blob;
  fields: ScannedFields;
}

/** Why the details can't simply be used. "failed" is not about the photo. */
type Problem = NonNullable<BillReading['problem']> | { kind: 'failed' };

function explain(problem: Problem): { title: string; text: string } {
  if (problem.kind === 'failed') {
    return {
      title: 'We couldn’t read your bill',
      text: 'Check your internet connection and scan it again, or type the details. The photo is saved with your item.',
    };
  }
  if (problem.kind === 'blurred') {
    return {
      title: 'This photo isn’t clear',
      text: 'Hold your phone steady in good light, with the whole bill in the picture.',
    };
  }
  const missing = problem.missing.map((name) =>
    name === 'name' ? 'item name' : name,
  );
  return {
    title: `We couldn’t find the ${missing.join(' and ')}`,
    text: 'Is the whole bill in the picture? You can also type what’s missing.',
  };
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
  const readerRef = useRef<BillReader>(undefined);
  const isBusyRef = useRef(false);
  const [isReady, setIsReady] = useState(false);
  const [bill, setBill] = useState<Blob>();
  const [result, setResult] = useState<{
    problem: Problem;
    fields: ScannedFields;
  }>();
  const [isUnreadable, setIsUnreadable] = useState(false);

  // Started with the camera, so that it loads while the user aims.
  const startReader = useCallback(() => {
    readerRef.current?.close();
    setIsReady(false);
    const reader = new BillReader(() => setIsReady(true));
    readerRef.current = reader;
    return reader;
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startReader();
    return () => {
      readerRef.current?.close();
      readerRef.current = undefined;
    };
  }, [startReader]);

  const read = async (photo: Blob) => {
    // The camera and a tap can both take the photo at the same moment.
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsUnreadable(false);

    let jpeg: Blob;
    try {
      jpeg = await toJpeg(photo, false);
    } catch {
      isBusyRef.current = false;
      setIsUnreadable(true);
      return;
    }
    const reader = readerRef.current;
    // Closed meanwhile.
    if (!reader) return;
    setBill(jpeg);
    try {
      const { fields, problem } = await reader.read(jpeg);
      if (problem) setResult({ fields, problem });
      else onScan({ bill: jpeg, fields });
    } catch {
      setResult({ fields: {}, problem: { kind: 'failed' } });
    }
  };

  const scanAgain = () => {
    if (result?.problem.kind === 'failed') startReader();
    isBusyRef.current = false;
    setResult(undefined);
    setBill(undefined);
  };

  const camera = useBillCamera(videoRef, !bill, (photo) => void read(photo));

  if (bill) {
    const fields = result?.fields ?? {};
    const hasFields = Object.keys(fields).length > 0;
    const { title, text } = result
      ? explain(result.problem)
      : isReady
        ? {
            title: 'Reading your bill',
            text: 'This takes a few seconds. You can check every detail before saving.',
          }
        : {
            title: 'Getting the scanner ready',
            text: 'The first scan downloads about 20 MB. After that it’s quicker.',
          };
    return (
      <ScannerDialog label="Scan receipt" closeLabel="Cancel" onClose={onClose}>
        <div className="cv-scanner__view">
          <div className="cv-scanner__guide">
            <BlobImage blob={bill} alt="Your bill" />
          </div>
          <div className="cv-scanner__reading" role="status">
            <h2>{title}</h2>
            <p>{text}</p>
          </div>
        </div>
        <footer className="cv-scanner__one">
          {result && (
            <Button block icon="scan-text" onClick={scanAgain}>
              Scan again
            </Button>
          )}
          <Button
            block
            variant="secondary"
            onClick={() => onScan({ bill, fields })}
          >
            {hasFields ? 'Use what we found' : 'Type it myself'}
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
