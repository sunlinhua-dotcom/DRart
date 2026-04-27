'use client';

import VersionControl from '@/components/VersionControl';
import { useAppStore } from '@/lib/store';
import { useCallback } from 'react';

interface Props {
  projectId: number;
}

export default function PSVersionPanel({ projectId }: Props) {
  const setCanvasImage = useAppStore(s => s.setCanvasImage);
  const setCanvasMode = useAppStore(s => s.setCanvasMode);
  const current = useAppStore(s => s.generatedImages[0]?.imageData ?? null);

  const onRestore = useCallback((img: string) => {
    setCanvasImage(img);
    setCanvasMode('smart');
  }, [setCanvasImage, setCanvasMode]);

  return (
    <div style={{ padding: 0 }}>
      <VersionControl
        projectId={projectId}
        currentImage={current}
        onRestore={onRestore}
      />
    </div>
  );
}
