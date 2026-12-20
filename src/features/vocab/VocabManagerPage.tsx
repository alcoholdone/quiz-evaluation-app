import { Plus, Trash2, Volume2 } from 'lucide-react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { useAppStore } from '@/app/store';
import { listUnits, loadUnitWords } from '@/content/registry';
import type { WordEntry, WordLabel } from '@/content/schemas';
import { speakEN } from '@/services/speech';
import { ModalDialog } from '@/shared/ui/ModalDialog';
import { ParentSubNav } from '@/shared/ui/ParentSubNav';
import { WordMediaView } from '@/shared/ui/WordMediaView';

export function VocabManagerPage() {
  const units = listUnits();
  const activeUnitId = useAppStore((s) => s.activeUnitId);
  const customVocabByUnit = useAppStore((s) => s.customVocabByUnit);
  const addCustomWord = useAppStore((s) => s.addCustomWord);
  const deleteCustomWord = useAppStore((s) => s.deleteCustomWord);
  const pushToast = useAppStore((s) => s.pushToast);

  const [unitId, setUnitId] = useState(activeUnitId);
  const [baseWords, setBaseWords] = useState<WordEntry[]>([]);
  const [wordText, setWordText] = useState('');
  const [meaning, setMeaning] = useState('');
  const [label, setLabel] = useState<WordLabel>('n');
  const [emoji, setEmoji] = useState('');
  const [explanation, setExplanation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<WordEntry | null>(null);

  const wordId = useId();
  const meaningId = useId();
  const labelId = useId();
  const emojiId = useId();
  const expId = useId();

  useEffect(() => {
    let active = true;
    void loadUnitWords(unitId).then((file) => {
      if (active) setBaseWords(file.words);
    });
    return () => {
      active = false;
    };
  }, [unitId]);

  const customList = customVocabByUnit[unitId] ?? [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanWord = wordText.trim();
    const cleanMeaning = meaning.trim();
    const cleanEmoji = emoji.trim();
    const cleanExp = explanation.trim();

    if (!cleanWord || !cleanMeaning || !cleanEmoji) {
      pushToast('กรุณากรอกคำศัพท์ คำแปล และอิโมจิให้ครบ', 'warn');
      return;
    }

    if (/[<>]/.test(cleanEmoji) || cleanEmoji.length > 16) {
      pushToast('ช่องอิโมจิรองรับเฉพาะอิโมจิหรือสัญลักษณ์สั้นๆ เท่านั้น (ไม่รับ HTML/SVG)', 'warn');
      return;
    }

    const exists = [...baseWords, ...customList].some(
      (item) => item.word.toLowerCase() === cleanWord.toLowerCase(),
    );
    if (exists) {
      pushToast('คำศัพท์นี้มีอยู่ในบทเรียนนี้แล้ว', 'warn');
      return;
    }

    const slug =
      cleanWord
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `custom-${Date.now()}`;

    const entry: WordEntry = {
      id: `custom-${slug}-${Date.now()}`,
      word: cleanWord,
      meaning: cleanMeaning,
      label,
      media: { kind: 'emoji', value: cleanEmoji },
      ...(cleanExp ? { explanation: cleanExp } : {}),
    };

    addCustomWord(unitId, entry);
    setWordText('');
    setMeaning('');
    setEmoji('');
    setExplanation('');
    pushToast(`เพิ่มคำศัพท์ "${cleanWord}" แล้ว — ไปฝึกได้ในหน้าบัตรคำและแบบฝึกหัด`, 'ok');
  };

  return (
    <div className="space-y-5">
      <ParentSubNav active="vocab" />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-dashed border-[#CBBFA9] pb-3">
        <div>
          <p className="text-xs text-ink-muted">คลังคำศัพท์เพิ่มเติม · Custom Vocab</p>
          <h1 className="mt-0.5 text-xl font-bold text-ink-strong">เพิ่มคำศัพท์เอง</h1>
        </div>
        <select
          aria-label="เลือกบทเรียนที่ต้องการจัดการคำศัพท์"
          value={unitId}
          onChange={(e) => setUnitId(e.target.value)}
          className="rounded-md border border-ink bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-strong"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code}: {u.titleEn}
            </option>
          ))}
        </select>
      </div>

      <section className="wb-card rounded-lg p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-ink-strong">เพิ่มคำศัพท์ใหม่เข้าบทเรียน</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={wordId} className="block text-xs font-semibold text-ink-strong">
              คำศัพท์ภาษาอังกฤษ *
            </label>
            <input
              id={wordId}
              type="text"
              lang="en"
              required
              value={wordText}
              onChange={(e) => setWordText(e.target.value)}
              placeholder="เช่น Cat"
              className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={meaningId} className="block text-xs font-semibold text-ink-strong">
              คำแปลภาษาไทย *
            </label>
            <input
              id={meaningId}
              type="text"
              required
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder="เช่น แมว"
              className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={labelId} className="block text-xs font-semibold text-ink-strong">
              ชนิดของคำ
            </label>
            <select
              id={labelId}
              value={label}
              onChange={(e) => setLabel(e.target.value as WordLabel)}
              className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
            >
              <option value="n">คำนาม (n.)</option>
              <option value="v">คำกริยา (v.)</option>
              <option value="adj">คำคุณศัพท์ (adj.)</option>
              <option value="prep">คำบุพบท (prep.)</option>
              <option value="phrase">วลี (phrase)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={emojiId} className="block text-xs font-semibold text-ink-strong">
              อิโมจิประกอบ *
            </label>
            <input
              id={emojiId}
              type="text"
              required
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
              placeholder="เช่น 🐱"
              className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label htmlFor={expId} className="block text-xs font-semibold text-ink-strong">
              คำอธิบายเพิ่มเติม (ไม่บังคับ)
            </label>
            <input
              id={expId}
              type="text"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="เช่น แมวเป็นสัตว์เลี้ยงน่ารัก"
              className="w-full rounded-md border-[1.5px] border-ink bg-card px-3 py-2 text-sm text-ink-strong"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="wb-btn inline-flex min-h-11 items-center gap-1.5 rounded-md bg-sage px-5 py-2 text-sm font-semibold text-paper"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              บันทึกคำศัพท์
            </button>
          </div>
        </form>
      </section>

      <section className="wb-card-flat overflow-x-auto rounded-lg">
        <table className="w-full min-w-[460px] border-collapse text-left text-xs">
          <caption className="border-b border-dashed border-[#D5C9B4] px-4 py-3 text-left text-sm font-bold text-ink-strong">
            คำศัพท์ที่เพิ่มเอง ({customList.length} คำ)
          </caption>
          <thead className="bg-desk text-[#5C4F45]">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                ภาพ
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                คำศัพท์
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                คำแปล
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                จัดการ
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#D5C9B4]">
            {customList.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                  ยังไม่มีคำศัพท์ที่เพิ่มเองในบทนี้
                </td>
              </tr>
            ) : (
              customList.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5">
                    <WordMediaView media={item.media} emojiClassName="text-2xl" />
                  </td>
                  <td
                    lang="en"
                    className="px-4 py-2.5 font-display text-sm font-bold text-ink-strong"
                  >
                    {item.word}
                  </td>
                  <td className="px-4 py-2.5">{item.meaning}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakEN(item.word, 0.8)}
                        aria-label={`ฟังเสียงคำว่า ${item.word}`}
                        className="wb-btn inline-flex h-8 w-8 items-center justify-center rounded bg-card text-ink"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(item)}
                        aria-label={`ลบคำว่า ${item.word}`}
                        className="wb-btn inline-flex h-8 items-center gap-1 rounded border-stamp-err bg-stamp-err-bg px-2 text-xs font-semibold text-stamp-err"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <ModalDialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="ยืนยันการลบคำศัพท์"
      >
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-sm text-ink">
              ต้องการลบคำศัพท์{' '}
              <strong lang="en" className="font-display">
                {confirmDelete.word}
              </strong>{' '}
              ({confirmDelete.meaning}) ออกจากบทเรียนนี้หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="wb-btn min-h-10 rounded-md bg-desk px-4 py-2 text-xs font-semibold text-ink-strong"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCustomWord(unitId, confirmDelete.id);
                  pushToast(`ลบคำศัพท์ "${confirmDelete.word}" แล้ว`, 'ok');
                  setConfirmDelete(null);
                }}
                className="wb-btn min-h-10 rounded-md border-stamp-err bg-stamp-err px-4 py-2 text-xs font-semibold text-paper"
              >
                ลบคำศัพท์
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
