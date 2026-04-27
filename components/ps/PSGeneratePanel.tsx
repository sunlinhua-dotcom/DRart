'use client';

import PromptInput from '@/components/PromptInput';
import QuickTags from '@/components/QuickTags';
import BatchWorkstation from '@/components/BatchWorkstation';
import PSSection from './PSSection';
import { useAppStore } from '@/lib/store';
import { Sparkles, Wand2, Grid3X3 } from 'lucide-react';

interface Props {
  projectId: number;
  onSubmit: (prompt: string, images: string[]) => void;
  sourceImage: string | null;
  disabled?: boolean;
}

/**
 * "生成" Tab contents — prompt, category tags, batch workstation.
 */
export default function PSGeneratePanel({ projectId, onSubmit, sourceImage, disabled }: Props) {
  const {
    selectedTag, setSelectedTag,
    setSelectedAspectRatio, setSelectedImageSize,
    setCategoryStylePrefix,
  } = useAppStore();

  return (
    <>
      <PSSection title="AI 生成" icon={<Sparkles size={11} />} defaultOpen>
        <PromptInput
          onSubmit={onSubmit}
          placeholder="键入设计指令…"
          disabled={disabled}
          showRatioSelector
          theme="dark"
        />
      </PSSection>

      <PSSection title="品类预设" icon={<Wand2 size={11} />} defaultOpen={false}>
        <QuickTags
          theme="dark"
          onSelect={(t) => setSelectedTag(t || null)}
          selected={selectedTag}
          onPresetChange={(preset) => {
            setSelectedAspectRatio(preset.aspectRatio);
            if (preset.imageSize) setSelectedImageSize(preset.imageSize);
            setCategoryStylePrefix(preset.stylePrefix);
          }}
        />
      </PSSection>

      <PSSection title="批量延展" icon={<Grid3X3 size={11} />} defaultOpen={false}>
        <BatchWorkstation projectId={projectId} sourceImage={sourceImage} />
      </PSSection>
    </>
  );
}
