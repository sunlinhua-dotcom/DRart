import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore, isRegionPin } from '@/lib/store';

describe('useAppStore — markPins', () => {
  beforeEach(() => {
    useAppStore.getState().clearMarkPins();
  });

  it('starts empty', () => {
    expect(useAppStore.getState().markPins).toEqual([]);
  });

  it('setMarkPins replaces all pins', () => {
    useAppStore.getState().setMarkPins([
      { id: 'a', rx: 0.1, ry: 0.1, instruction: '', positionDesc: '', useSAM: true },
    ]);
    expect(useAppStore.getState().markPins).toHaveLength(1);
  });

  it('updateMarkPin patches one pin', () => {
    useAppStore.getState().setMarkPins([
      { id: 'a', rx: 0.1, ry: 0.1, instruction: '', positionDesc: '', useSAM: true },
    ]);
    useAppStore.getState().updateMarkPin('a', { instruction: 'change red' });
    expect(useAppStore.getState().markPins[0].instruction).toBe('change red');
  });

  it('removeMarkPin removes by id', () => {
    useAppStore.getState().setMarkPins([
      { id: 'a', rx: 0, ry: 0, instruction: '', positionDesc: '', useSAM: true },
      { id: 'b', rx: 0, ry: 0, instruction: '', positionDesc: '', useSAM: true },
    ]);
    useAppStore.getState().removeMarkPin('a');
    expect(useAppStore.getState().markPins).toHaveLength(1);
    expect(useAppStore.getState().markPins[0].id).toBe('b');
  });

  it('removeMarkPin clears activePin if it was active', () => {
    useAppStore.getState().setMarkPins([
      { id: 'a', rx: 0, ry: 0, instruction: '', positionDesc: '', useSAM: true },
    ]);
    useAppStore.getState().setActivePin('a');
    useAppStore.getState().removeMarkPin('a');
    expect(useAppStore.getState().activePin).toBeNull();
  });
});

describe('isRegionPin', () => {
  it('returns false for point pins', () => {
    expect(isRegionPin({
      id: 'p', rx: 0.5, ry: 0.5, instruction: '', positionDesc: '', useSAM: true,
    })).toBe(false);
  });

  it('returns true for region pins', () => {
    expect(isRegionPin({
      id: 'r', rx: 0.1, ry: 0.1, regionRx2: 0.5, regionRy2: 0.5,
      instruction: '', positionDesc: '', useSAM: true,
    })).toBe(true);
  });
});

describe('useAppStore — selectedImageModel', () => {
  it('defaults to gemini-image', () => {
    expect(useAppStore.getState().selectedImageModel).toBe('gemini-image');
  });

  it('can switch to gpt-image-2', () => {
    useAppStore.getState().setSelectedImageModel('gpt-image-2');
    expect(useAppStore.getState().selectedImageModel).toBe('gpt-image-2');
    // 切回
    useAppStore.getState().setSelectedImageModel('gemini-image');
  });
});

describe('useAppStore — inpaintHistory', () => {
  beforeEach(() => {
    useAppStore.setState({ inpaintHistory: [], canvasImage: null });
  });

  it('pushInpaintHistory caps at 5', () => {
    const { pushInpaintHistory } = useAppStore.getState();
    for (let i = 0; i < 10; i++) {
      pushInpaintHistory(`data:img${i}`);
    }
    expect(useAppStore.getState().inpaintHistory).toHaveLength(5);
    // 最新的在前
    expect(useAppStore.getState().inpaintHistory[0]).toBe('data:img9');
  });

  it('popInpaintHistory shifts and updates canvasImage', () => {
    const s = useAppStore.getState();
    s.pushInpaintHistory('a');
    s.pushInpaintHistory('b');
    s.pushInpaintHistory('c');
    s.popInpaintHistory();
    const after = useAppStore.getState();
    expect(after.inpaintHistory).toEqual(['b', 'a']);
    expect(after.canvasImage).toBe('b');
  });
});

describe('useAppStore — resetProjectScopedState', () => {
  it('clears canvas / pins / overlays / history', () => {
    const s = useAppStore.getState();
    s.setCanvasImage('data:test');
    s.setMarkPins([{ id: 'a', rx: 0, ry: 0, instruction: '', positionDesc: '', useSAM: true }]);
    s.pushInpaintHistory('h1');
    s.resetProjectScopedState();
    const after = useAppStore.getState();
    expect(after.canvasImage).toBeNull();
    expect(after.markPins).toEqual([]);
    expect(after.inpaintHistory).toEqual([]);
  });
});
