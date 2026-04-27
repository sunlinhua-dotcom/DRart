# LOVARTFAKE Recovery Log

- Total saved files: **74**
  - From Write: 24
  - From Edit chain: 40
  - From Read snapshot only: 10
- Partial-content files (truncated Reads, may be incomplete): 24
- Edits that couldn't apply: 10
- Files referenced but no content captured: 1
- Paths dropped because later became directories: 1

## Partial / possibly truncated

- `LOG.md`
- `app/actions/background.ts`
- `app/actions/inpaint.ts`
- `app/actions/mark-edit.ts`
- `app/actions/multi-view.ts`
- `app/actions/ocr-detect.ts`
- `app/actions/recognize.ts`
- `app/globals.css`
- `app/project/[id]/page.tsx`
- `app/projects/page.tsx`
- `app/settings/page.tsx`
- `components/AgentPanel.tsx`
- `components/BatchWorkstation.tsx`
- `components/BrandDNAEditor.tsx`
- `components/ElementActionPanel.tsx`
- `components/LayerTree.tsx`
- `components/QuickTags.tsx`
- `components/SmartCanvas.tsx`
- `components/VersionControl.tsx`
- `components/WorkflowCanvas.tsx`
- `components/ps/PSMenuBar.tsx`
- `components/ps/PSOptionsBar.tsx`
- `lib/db.ts`
- `lib/store.ts`

## Referenced but not recovered (no Write/Edit/Read content seen)

- `app/login`

## Edit failures (skipped)

- `components/ElementActionPanel.tsx` — old_string not found (3×)
- `components/AgentPanel.tsx` — old_string not found (2×)
- `LOG.md` — old_string not found (1×)
- `app/actions/mark-edit.ts` — old_string not found (1×)
- `app/actions/inpaint.ts` — old_string not found (1×)
- `app/actions/recognize.ts` — no base content yet (Edit before any Write/Read) (1×)
- `components/ps/PSMenuBar.tsx` — old_string not found (1×)
