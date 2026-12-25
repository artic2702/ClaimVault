'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraView, ScannerDialog } from '@/components/ScannerDialog';
import { Banner } from '@/components/ui';
import { fullFrame, useCamera } from '@/hooks/useCamera';
import type { BarcodeResult } from '@/lib/barcode';

export type FoundCode = Extract<BarcodeResult, { value: string }>;

const CHECK_EVERY = 300;

/** What to do when a photo or the camera shows no usable barcode. */
const HELP = {
  product: {
    title: 'That is the product code',
    text: 'It’s the same on every box. Look for the barcode marked S/N, Serial or IMEI.',
  },
  several: {
    title: 'There is more than one barcode',
    text: 'Move closer, so that only the one marked S/N, Serial or IMEI is in the picture.',
  },
  none: {
    title: 'No serial number found',
    text: 'Choose a sharper photo with only the barcode, or type the number.',
  },
  unreadable: {
    title: 'This photo can’t be opened',
    text: 'Choose another photo, or take a new one.',
  },
};

/** Closes by itself as soon as it has read a serial number or IMEI. */
export function BarcodeScanner({
  onClose,
  onFound,
}: {
  onClose: () => void;
  onFound: (code: FoundCode) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [help, setHelp] = useState<keyof typeof HELP>();
  const camera = useCamera(videoRef, true);
  const { track } = camera;
  const onFoundRef = useRef(onFound);
  useEffect(() => {
    onFoundRef.current = onFound;
  });

  useEffect(() => {
    if (!track) return;
    let isStopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let previous = '';
    const check = async () => {
      const video = videoRef.current;
      if (video?.videoWidth) {
        const canvas = fullFrame(video);
        const picture = canvas
          .getContext('2d')!
          .getImageData(0, 0, canvas.width, canvas.height);
        // Loaded here, as most people never scan a barcode.
        const { readCode } = await import('@/lib/barcode');
        const result = await readCode(picture);
        if (isStopped) return;
        if ('value' in result) {
          // Twice the same: a blurred picture can give a wrong number once.
          if (result.value === previous) return onFoundRef.current(result);
          previous = result.value;
        } else if (result.kind !== 'none') {
          setHelp(result.kind);
        }
      }
      timer = setTimeout(run, CHECK_EVERY);
    };
    const run = () => {
      check().catch(() => {
        if (!isStopped) timer = setTimeout(run, 2000);
      });
    };
    run();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [track]);

  const readFile = async (file: File) => {
    setHelp(undefined);
    try {
      const { readCode } = await import('@/lib/barcode');
      const result = await readCode(file);
      if ('value' in result) onFoundRef.current(result);
      else setHelp(result.kind);
    } catch {
      setHelp('unreadable');
    }
  };

  return (
    <ScannerDialog
      label="Scan barcode"
      closeLabel="Close camera"
      onClose={onClose}
      camera={camera}
    >
      <CameraView
        videoRef={videoRef}
        camera={camera}
        subject="barcode"
        hint="Hold the barcode marked S/N, Serial or IMEI inside the corners"
        notice={
          help && (
            <div role="status">
              <Banner kind="warning" title={HELP[help].title}>
                {HELP[help].text}
              </Banner>
            </div>
          )
        }
        onPick={(file) => void readFile(file)}
      />
    </ScannerDialog>
  );
}
