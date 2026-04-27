'use client';

import BrandDNAEditor from '@/components/BrandDNAEditor';
import BrandValidator from '@/components/BrandValidator';
import ToneEditor from '@/components/ToneEditor';
import PSSection from './PSSection';
import { Award, CheckCircle, Volume2 } from 'lucide-react';

interface Props {
  projectId: number;
}

export default function PSBrandPanel({ projectId }: Props) {
  return (
    <>
      <PSSection title="品牌 DNA" icon={<Award size={11} />} defaultOpen>
        <BrandDNAEditor projectId={projectId} />
      </PSSection>
      <PSSection title="品牌校验" icon={<CheckCircle size={11} />} defaultOpen={false}>
        <BrandValidator projectId={projectId} />
      </PSSection>
      <PSSection title="项目调性" icon={<Volume2 size={11} />} defaultOpen={false}>
        <ToneEditor projectId={projectId} />
      </PSSection>
    </>
  );
}
